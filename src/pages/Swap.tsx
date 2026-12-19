import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useNavigate, useOutletContext } from "react-router-dom";
import {
  GoArrowDown,
  GoArrowLeft,
  GoArrowRight,
  GoCheck,
  GoChevronDown,
  GoX,
} from "react-icons/go";
import { IoArrowDownSharp } from "react-icons/io5";
import back from "../assets/back.svg";
import swap from "../assets/Swap direction.svg";
import type { LayoutContext } from "../layout/AppLayout";
import mark from "../assets/checkbox.svg";

// What Home gets back when a swap goes through. Home can use it to update the
// balance it shows (see onSwapped below).
export type SwapResult = {
  from: string; // the token that was paid, e.g. "USDC"
  to: string; // the token that was received, e.g. "ETH"
  paid: number;
  received: number;
  fee: number; // the network fee, always paid in USDC
  balances: Record<string, number>; // every balance after the swap
};

type SwapProps = {
  onBack: () => void; // back to Home
  // The "Back to wallet" buttons on the Swap complete screen. Home passes a
  // version that dissolves in 180ms (Figma). If left out, onBack is used.
  onBackToWallet?: () => void;
  // The USDC balance. It is only used the first time, to start the wallet with
  // that much USDC. If left out, the wallet starts with 1250 USDC.
  available?: number;
  // Called once a swap has gone through (optional)
  onSwapped?: (result: SwapResult) => void;
};

// The Swap flow. Home shows it (same page, same route) when the Swap button
// is tapped. It has its own screens inside it:
//   1. first screen  ("Simple swaps. More possibilities.", pick the tokens and
//      type the amount)
//   2. Review swap screen ("Your swap, at a glance")
//   3. Swap complete screen ("A fresh balance.", shown after "Confirm swap")
type SwapStep = 1 | 2 | 3;

/* --------------------------------- Tokens --------------------------------- */

// The tokens you can swap between on Base. The prices are ILLUSTRATIVE (the
// screens say "Illustrative quote · Not a live market price."). To use live
// prices, replace getQuote() below with a call to your swap API / DEX router.
const SYMBOLS = ["ETH", "USDC", "USDT", "DAI", "cbBTC"] as const;
type Sym = (typeof SYMBOLS)[number];

type Token = {
  symbol: Sym;
  name: string;
  glyph: string; // the letter inside the round icon
  color: string; // the colour of the round icon
  price: number; // price in USD
  inputDp: number; // most decimals the amount box accepts
  shownDp: number; // most decimals shown when a result is displayed
};

const TOKENS: Record<Sym, Token> = {
  ETH: {
    symbol: "ETH",
    name: "Ethereum",
    glyph: "Ξ",
    color: "#627EEA",
    price: 2000,
    inputDp: 8,
    shownDp: 6,
  },
  USDC: {
    symbol: "USDC",
    name: "USD Coin",
    glyph: "$",
    color: "#2775CA",
    price: 1,
    inputDp: 6,
    shownDp: 2,
  },
  USDT: {
    symbol: "USDT",
    name: "Tether USD",
    glyph: "₮",
    color: "#26A17B",
    price: 1,
    inputDp: 6,
    shownDp: 2,
  },
  DAI: {
    symbol: "DAI",
    name: "Dai",
    glyph: "◈",
    color: "#F5AC37",
    price: 1,
    inputDp: 6,
    shownDp: 2,
  },
  cbBTC: {
    symbol: "cbBTC",
    name: "Coinbase Wrapped BTC",
    glyph: "₿",
    color: "#F7931A",
    price: 90000,
    inputDp: 8,
    shownDp: 8,
  },
};

const TOKEN_LIST: Token[] = SYMBOLS.map((s) => TOKENS[s]);

type Balances = Record<Sym, number>;

// What the demo wallet holds the first time. USDC is replaced by the
// "available" prop when Home passes it.
const DEFAULT_BALANCES: Balances = {
  ETH: 0.85,
  USDC: 1250,
  USDT: 320,
  DAI: 150,
  cbBTC: 0.0125,
};

// Balances are kept for the browser tab (sessionStorage), so a swap still shows
// after you leave the Swap screens or refresh. Closing the tab resets them.
const BALANCES_KEY = "kuda-swap-balances";

const loadBalances = (usdc: number | undefined): Balances => {
  const out: Balances = {
    ...DEFAULT_BALANCES,
    USDC: usdc !== undefined && usdc >= 0 ? usdc : DEFAULT_BALANCES.USDC,
  };
  try {
    const raw = sessionStorage.getItem(BALANCES_KEY);
    if (raw) {
      const saved = JSON.parse(raw) as Partial<Record<Sym, unknown>>;
      for (const s of SYMBOLS) {
        const v = saved?.[s];
        if (typeof v === "number" && Number.isFinite(v) && v >= 0) out[s] = v;
      }
    }
  } catch {
    // storage blocked: just use the starting balances
  }
  return out;
};

const saveBalances = (b: Balances) => {
  try {
    sessionStorage.setItem(BALANCES_KEY, JSON.stringify(b));
  } catch {
    // storage blocked: the balances just won't survive a refresh
  }
};

/* --------------------------------- The swap --------------------------------- */

// The network fee, paid in USDC (the screens show "0.02 USDC")
const SWAP_FEE = 0.02;
const FEE_TEXT = "0.02 USDC";

// The slippage choices, in percent. 0.5 is what the design shows.
const SLIPPAGE_OPTIONS = [0.1, 0.5, 1];
const DEFAULT_SLIPPAGE = 0.5;

// How long the "Getting best price…" moment lasts after you change the amount
// or a token (milliseconds)
const QUOTE_MS = 350;

// The confirm sequence on the Review swap screen: first the wallet asks you to
// confirm, then the swap is sent (milliseconds)
const SIGN_MS = 1400;
const SEND_MS = 1800;

const round = (n: number, dp: number) => {
  const f = 10 ** dp;
  return Math.round(n * f) / f;
};

// 1250 -> "1,250.00", 0.04975 -> "0.04975" (at least minDp, at most maxDp)
const fmt = (n: number, maxDp: number, minDp = 2, group = true) =>
  n.toLocaleString("en-US", {
    minimumFractionDigits: minDp,
    maximumFractionDigits: Math.max(maxDp, minDp),
    useGrouping: group,
  });

// A typed amount ("100.5") as a number. Empty or invalid gives 0.
const toAmount = (s: string) => {
  const n = parseFloat(s);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

// Keeps only what a crypto amount can be: digits and one dot, and no more
// decimals than the token allows
const cleanAmount = (raw: string, dp: number) => {
  let s = raw.replace(/[^0-9.]/g, "");
  const dot = s.indexOf(".");
  if (dot !== -1) {
    s =
      s.slice(0, dot + 1) +
      s
        .slice(dot + 1)
        .replace(/\./g, "")
        .slice(0, dp);
  }
  if (s.startsWith(".")) s = `0${s}`;
  if (s.length > 1 && s[0] === "0" && s[1] !== ".") {
    s = s.replace(/^0+/, "") || "0";
    if (s.startsWith(".")) s = `0${s}`;
  }
  const [int = "", dec] = s.split(".");
  const intPart = int.slice(0, 12);
  return dec === undefined ? intPart : `${intPart}.${dec}`;
};

// 0.5 -> "0.5", 100 -> "100" (for putting a number back in the amount box)
const toInput = (n: number, dp: number) =>
  n.toFixed(dp).replace(/\.?0+$/, "") || "0";

// The quote. Replace this with your swap API / DEX call for live prices.
const getQuote = (from: Token, to: Token, amount: number, slippage: number) => {
  const out =
    amount > 0 ? round((amount * from.price) / to.price, to.shownDp) : 0;
  const min = round(out * (1 - slippage / 100), to.shownDp);
  return { out, min };
};

// "1 ETH = 2,000 USDC": the price of one token you are buying, in the token you
// are paying with
const fmtRate = (v: number) =>
  v >= 1 ? fmt(v, 2, 0) : fmt(Number(v.toPrecision(4)), 10, 0);

// Why the swap can't go ahead with the balances: null = it can.
//   "funds": not enough of the token being paid
//   "fee":   not enough USDC for the network fee
const balanceProblem = (
  b: Balances,
  from: Sym,
  amount: number,
): "funds" | "fee" | null => {
  const EPS = 1e-9;
  if (amount > b[from] + EPS) return "funds";
  const usdcNeeded = from === "USDC" ? amount + SWAP_FEE : SWAP_FEE;
  if (usdcNeeded > b.USDC + EPS) return "fee";
  return null;
};

const problemMessage = (p: "funds" | "fee", from: Sym) =>
  p === "funds"
    ? `Not enough ${from} to make this swap.`
    : "Not enough USDC to cover the swap and the network fee.";

// What a finished swap looks like (the Swap complete screen shows it)
type Receipt = {
  from: Token;
  to: Token;
  paid: number;
  received: number;
};

// How long the Review swap and Swap complete wireframes stay on screen
// (milliseconds)
const WIREFRAME_MS = 1200;

// These live outside the components, so they reset on a browser refresh but not
// when you move between screens. That way each wireframe shows once per refresh.
let reviewWireframeShown = false;
let completeWireframeShown = false;

// Shared look of the cards on desktop (same as the other screens of Home)
const cardCls = "rounded-2xl border border-[#EDE9F1] bg-white p-7";

// The two-column layout on desktop. The left card is always 648px wide, so the
// boxes inside it are exactly 590px, as in the design. From 1400px the right
// column sits next to it; below that the cards stack and keep the same width.
const twoColGrid =
  "grid gap-6 min-[1400px]:grid-cols-[648px_minmax(0,1fr)] min-[1400px]:items-start";
const leftCardCls = `${cardCls} w-full max-w-[648px]`;
const rightColCls =
  "flex w-full max-w-[648px] flex-col gap-5 min-[1400px]:max-w-none";

// The look of a main button that can't be used yet
const disabledBtnCls =
  "disabled:cursor-not-allowed disabled:bg-[#E4DCEB] disabled:text-[#8F849A]";

/* ------------------------------- Dissolve ------------------------------- */

// Figma interaction: Dissolve · Ease out · 200ms (same as the Home page).
// The "Back to wallet" buttons on the Swap complete screen use 180ms instead:
// Home passes that in through the onBackToWallet prop.
const DISSOLVE_MS = 200;
const DISSOLVE_EASING = "ease-out";

// Sets the timing of the next dissolve. It is written every time, so each
// dissolve can have its own duration (200ms, or 180ms for Back to wallet)
const setDissolveStyle = (ms: number) => {
  let style = document.getElementById(
    "dissolve-style",
  ) as HTMLStyleElement | null;
  if (!style) {
    style = document.createElement("style");
    style.id = "dissolve-style";
    document.head.appendChild(style);
  }
  style.textContent = `::view-transition-group(root),::view-transition-old(root),::view-transition-new(root){animation-duration:${ms}ms;animation-timing-function:${DISSOLVE_EASING};}`;
};

// Crossfades from the current screen to the next one
const dissolve = (update: () => void, ms: number = DISSOLVE_MS) => {
  if (
    !document.startViewTransition ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    update(); // older browsers, or reduced motion: switch without the animation
    return;
  }
  setDissolveStyle(ms);
  // flushSync makes React render the new screen immediately, so it can be faded in
  document.startViewTransition(() => flushSync(update));
};

/* ------------------------------- Wireframe ------------------------------- */

const Bar = ({ className = "" }: { className?: string }) => (
  <div className={`rounded-[3px] bg-[#D9D9D9] ${className}`} />
);

const Box = ({ className = "" }: { className?: string }) => (
  <div className={`rounded-2xl bg-[#F0F0F0] ${className}`} />
);

// Loading placeholder for the first Swap screen. Home shows it (inside its own
// loading wrapper) until the screen is ready. Same sizes as the real screen.
export const SwapWireframe = () => (
  <div
    role="status"
    aria-busy="true"
    className="animate-pulse motion-reduce:animate-none"
  >
    <span className="sr-only">Loading</span>

    {/* ---------------------- mobile + tablet (below 900px) ---------------------- */}
    <div className="mx-auto w-full max-w-[520px] p-6 pb-8 max-[321px]:px-4 min-[900px]:hidden">
      <div className="flex items-center gap-3">
        <Box className="size-[38px] shrink-0 rounded-xl" />
        <Bar className="h-[9px] w-24" />
      </div>

      <div className="mt-9 flex h-[19.5px] items-center">
        <Bar className="h-[7px] w-44" />
      </div>

      <Box className="mt-8 h-[144.5px] w-full rounded-[20px]" />
      <div className="mx-auto my-3 size-12 rounded-full bg-[#F0F0F0]" />
      <Box className="h-[131.5px] w-full rounded-[20px]" />

      <Box className="mt-[25px] h-[113.5px] w-full rounded-[20px]" />

      <div className="mt-[38px] flex h-[19.5px] items-center">
        <Bar className="h-[7px] w-[70%]" />
      </div>

      <Bar className="mt-10 h-13.5 w-full rounded-[14px]" />
    </div>

    {/* --------------------------- desktop (900px and up) --------------------------- */}
    <div className="hidden w-full max-w-[1208px] px-12 pt-9 pb-12 min-[900px]:block">
      <Box className="h-[52px] w-[156px] rounded-xl" />

      <div className="mt-[26px] flex h-10 items-center">
        <Bar className="h-8 w-[min(485px,70%)]" />
      </div>

      <div className={`mt-[26px] ${twoColGrid}`}>
        <Box className="h-[561px] w-full max-w-[648px]" />

        <div className={rightColCls}>
          <Box className="h-[239px] w-full" />
          <Box className="h-[105px] w-full min-[1400px]:h-[124px]" />
        </div>
      </div>
    </div>
  </div>
);

// Loading placeholder for the Review swap screen. Same sizes as the real screen.
const ReviewSwapWireframe = () => (
  <div
    role="status"
    aria-busy="true"
    className="animate-pulse motion-reduce:animate-none"
  >
    <span className="sr-only">Loading</span>

    {/* ---------------------- mobile + tablet (below 900px) ---------------------- */}
    <div className="mx-auto w-full max-w-[520px] p-6 min-[900px]:hidden">
      <Box className="size-[38px] rounded-xl" />
      <div className="mt-[38px] flex h-[19.5px] items-center">
        <Bar className="h-[7px] w-44" />
      </div>
      <Box className="mt-8 h-[141px] w-full" />
      <Box className="mt-8 h-[230px] w-full" />
      <Box className="mt-6 h-[106px] w-full" />
      <Bar className="mt-8 h-13.5 w-full rounded-[14px]" />
    </div>

    {/* --------------------------- desktop (900px and up) --------------------------- */}
    <div className="hidden w-full max-w-[1208px] px-12 pt-9 pb-12 min-[900px]:block">
      <Box className="h-[52px] w-[152px] rounded-xl" />

      <div className="mt-[26px] flex h-10 items-center">
        <Bar className="h-8 w-[min(335px,70%)]" />
      </div>

      <div className={`mt-[26px] ${twoColGrid}`}>
        <Box className="h-[537px] w-full max-w-[648px]" />

        <div className={rightColCls}>
          <Box className="h-[279px] w-full" />
        </div>
      </div>
    </div>
  </div>
);

// Loading placeholder for the Swap complete screen. Same sizes and spacing as
// the real screen, so nothing jumps when it appears.
const SwapCompleteWireframe = () => (
  <div
    role="status"
    aria-busy="true"
    className="animate-pulse motion-reduce:animate-none"
  >
    <span className="sr-only">Loading</span>

    {/* ---------------------- mobile + tablet (below 900px) ---------------------- */}
    <div className="mx-auto w-full max-w-[520px] p-6 pb-8 max-[321px]:px-4 min-[900px]:hidden">
      <div className="flex items-center gap-3">
        <Box className="size-[38px] shrink-0 rounded-xl" />
        <Bar className="h-[9px] w-28" />
      </div>

      <div className="mx-auto mt-13 size-24 rounded-full bg-[#F0F0F0]" />

      <div className="mt-9 flex h-9 items-center justify-center">
        <Bar className="h-7 w-[62%]" />
      </div>

      <div className="mt-5 flex h-10 items-center justify-center">
        <Bar className="h-8 w-[46%]" />
      </div>

      <div className="mt-4 flex h-5 items-center justify-center">
        <Bar className="h-[7px] w-[58%]" />
      </div>

      <Box className="mt-[54px] h-[170px] w-full" />

      <div className="mt-11 flex h-[18px] items-center justify-center">
        <Bar className="h-[7px] w-[52%]" />
      </div>

      <Bar className="mt-16 h-13.5 w-full rounded-[14px]" />
    </div>

    {/* --------------------------- desktop (900px and up) --------------------------- */}
    <div className="hidden w-full max-w-[1208px] px-12 pt-9 pb-12 min-[900px]:block">
      <Box className="h-[52px] w-[155px] rounded-xl" />

      <div className="mt-[26px] flex h-10 items-center">
        <Bar className="h-8 w-[min(226px,70%)]" />
      </div>

      <div className={`mt-[26px] ${twoColGrid}`}>
        <Box className="h-[384px] w-full max-w-[648px]" />

        <div className={rightColCls}>
          <Box className="h-[239px] w-full" />
          <Box className="h-[105px] w-full" />
          <Box className="h-[52px] w-full rounded-xl" />
        </div>
      </div>
    </div>
  </div>
);

/* ------------------------------ Token pieces ------------------------------ */

// The round icon of a token
const TokenIcon = ({
  token,
  className = "size-7 text-[13px]",
}: {
  token: Token;
  className?: string;
}) => (
  <span
    aria-hidden="true"
    style={{ backgroundColor: token.color }}
    className={`grid shrink-0 place-items-center rounded-full font-bold text-white ${className}`}
  >
    {token.glyph}
  </span>
);

// The button that shows the chosen token and opens the token list
const TokenButton = ({
  token,
  label,
  onClick,
  desktop = false,
}: {
  token: Token;
  label: string;
  onClick: () => void;
  desktop?: boolean;
}) => (
  <button
    type="button"
    onClick={onClick}
    aria-haspopup="dialog"
    aria-label={`${label}: ${token.symbol}. Change token`}
    className={
      desktop
        ? "flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-white pr-2 pl-1 text-[13px] font-medium text-[#21162D] hover:bg-[#EFEAF3]"
        : "flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-full bg-white pr-2.5 pl-1.5 text-[16px] font-semibold text-[#522A68] hover:bg-[#EFEAF3]"
    }
  >
    <TokenIcon
      token={token}
      className={desktop ? "size-5 text-[11px]" : "size-7 text-[13px]"}
    />
    {token.symbol}
    <GoChevronDown
      aria-hidden="true"
      className={desktop ? "size-3" : "size-4"}
    />
  </button>
);

// The 0.1% / 0.5% / 1% choices for the slippage tolerance
const SlippagePicker = ({
  value,
  onChange,
  idleBg,
}: {
  value: number;
  onChange: (v: number) => void;
  idleBg: string; // the background of the choices that aren't selected
}) => (
  <div role="radiogroup" aria-label="Slippage tolerance" className="flex gap-1">
    {SLIPPAGE_OPTIONS.map((v) => {
      const on = v === value;
      return (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={on}
          onClick={() => onChange(v)}
          className={`h-6 cursor-pointer rounded-md px-2 text-[12px] font-medium ${
            on ? "bg-[#522A68] text-white" : `${idleBg} text-[#522A68]`
          }`}
        >
          {v}%
        </button>
      );
    })}
  </div>
);

// The list of tokens (a sheet on phones, a dialog on desktop)
const TokenPicker = ({
  title,
  selected,
  balances,
  onSelect,
  onClose,
}: {
  title: string;
  selected: Sym;
  balances: Balances;
  onSelect: (sym: Sym) => void;
  onClose: () => void;
}) => {
  const [query, setQuery] = useState("");
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  // Esc closes it. Focus moves in, and goes back to the button when it closes.
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    panelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeRef.current();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      previous?.focus?.();
    };
  }, []);

  const q = query.trim().toLowerCase();
  const list = TOKEN_LIST.filter(
    (t) =>
      !q ||
      t.symbol.toLowerCase().includes(q) ||
      t.name.toLowerCase().includes(q),
  );

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-[#21162D]/40 min-[900px]:items-center min-[900px]:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className="flex max-h-[85vh] w-full max-w-[440px] flex-col rounded-t-3xl bg-white p-5 outline-none min-[900px]:rounded-3xl"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-[17px] font-semibold text-[#21162D]">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid size-9 cursor-pointer place-items-center rounded-full bg-[#F6F3F8] text-[#522A68] hover:bg-[#EFEAF3]"
          >
            <GoX aria-hidden="true" className="size-5" />
          </button>
        </div>

        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search name or symbol"
          aria-label="Search tokens"
          autoComplete="off"
          className="mt-4 h-12 w-full rounded-xl bg-[#F6F3F8] px-4 text-[16px] text-[#21162D] outline-none placeholder:text-[#756C7E] focus:ring-2 focus:ring-[#522A68]/30"
        />

        <ul className="mt-3 flex min-h-0 flex-col gap-1 overflow-y-auto">
          {list.map((t) => {
            const on = t.symbol === selected;
            return (
              <li key={t.symbol}>
                <button
                  type="button"
                  onClick={() => onSelect(t.symbol)}
                  aria-pressed={on}
                  className={`flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-[#F6F3F8] ${
                    on ? "bg-[#F6F3F8]" : ""
                  }`}
                >
                  <TokenIcon token={t} className="size-9 text-[15px]" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold text-[#21162D]">
                      {t.symbol}
                    </span>
                    <span className="block truncate text-[12px] text-[#756C7E]">
                      {t.name}
                    </span>
                  </span>
                  <span className="shrink-0 text-right text-[13px] font-medium text-[#21162D]">
                    {fmt(balances[t.symbol], t.shownDp, 0, false)}
                  </span>
                  {on && (
                    <GoCheck
                      aria-hidden="true"
                      className="size-4 shrink-0 text-[#522A68]"
                    />
                  )}
                </button>
              </li>
            );
          })}

          {list.length === 0 && (
            <li className="px-3 py-6 text-center text-[13px] text-[#756C7E]">
              No token matches “{query.trim()}”.
            </li>
          )}
        </ul>
      </div>
    </div>
  );
};

/* ------------------------------- Review swap ------------------------------- */

type ReviewSwapProps = {
  from: Token;
  to: Token;
  amount: number; // how much of "from" is paid
  out: number; // how much of "to" is received
  min: number; // the least that will be received (after slippage)
  slippage: number; // percent
  balances: Balances;
  onBack: () => void; // back to the first Swap screen
  onConfirmed: () => void; // the swap went through: show the next screen
};

type ConfirmStage = "idle" | "signing" | "sending";

const ReviewSwap = ({
  from,
  to,
  amount,
  out,
  min,
  slippage,
  balances,
  onBack,
  onConfirmed,
}: ReviewSwapProps) => {
  const [loading, setLoading] = useState(!reviewWireframeShown);

  // null, or the reason the balance doesn't cover the swap
  const [problem, setProblem] = useState<"funds" | "fee" | null>(null);

  // idle -> the wallet asks to confirm ("signing") -> the swap is sent
  const [stage, setStage] = useState<ConfirmStage>("idle");
  const timers = useRef<number[]>([]);
  const busy = stage !== "idle";

  // Stops the confirm timers if the screen is closed
  useEffect(
    () => () => {
      timers.current.forEach((t) => window.clearTimeout(t));
    },
    [],
  );

  // The Confirm swap buttons (mobile and desktop). Figma: On click ·
  // Conditional. If the balance covers the swap and the fee, the wallet step
  // runs and the next screen dissolves in. If not, this screen stays and shows
  // a message.
  const handleConfirm = () => {
    if (busy) return;

    const found = balanceProblem(balances, from.symbol, amount);
    if (found) {
      setProblem(found);
      return;
    }

    setProblem(null);
    setStage("signing");
    timers.current.push(window.setTimeout(() => setStage("sending"), SIGN_MS));
    timers.current.push(window.setTimeout(onConfirmed, SIGN_MS + SEND_MS));
  };

  const confirmLabel =
    stage === "signing"
      ? "Confirm in your wallet…"
      : stage === "sending"
        ? "Swapping…"
        : "Confirm swap";

  // The message for the "not enough balance" branch (unstyled, placeholder text)
  const insufficientMessage = problem ? (
    <p role="alert">{problemMessage(problem, from.symbol)}</p>
  ) : null;

  // The rows of the Review swap screen
  const totalDeducted =
    from.symbol === "USDC"
      ? `${fmt(amount + SWAP_FEE, 6, 2)} USDC`
      : `${fmt(amount, from.inputDp, 0)} ${from.symbol} + ${FEE_TEXT}`;
  const reviewRows = [
    { label: "Network", value: "Base" },
    {
      label: "Minimum received",
      value: `${fmt(min, to.shownDp, 2)} ${to.symbol}`,
    },
    { label: "Slippage tolerance", value: `${slippage}%` },
    { label: "Network fee", value: FEE_TEXT },
    { label: "Total deducted", value: totalDeducted },
  ];
  const route = `Illustrative quote · Route: ${from.symbol} → ${to.symbol}`;
  const payText = `${fmt(amount, from.inputDp, 0)} ${from.symbol}`;
  const getText = `≈ ${fmt(out, to.shownDp, 2)} ${to.symbol}`;

  // Hides the wireframe after a moment
  useEffect(() => {
    if (!loading) return;
    const timer = setTimeout(() => {
      reviewWireframeShown = true;
      setLoading(false);
    }, WIREFRAME_MS);
    return () => clearTimeout(timer);
  }, [loading]);

  if (loading) return <ReviewSwapWireframe />;

  return (
    <>
      {/* ------------------------ Mobile + tablet (below 900px) ------------------------ */}
      <div className="mx-auto w-full max-w-130 p-6 min-[900px]:hidden">
        <button
          type="button"
          onClick={onBack}
          disabled={busy}
          aria-label="Back"
          className="cursor-pointer flex gap-3 items-center disabled:cursor-not-allowed disabled:opacity-50"
        >
          <img src={back} alt="" />

          <h2 className="font-semibold text-[#21162D] text-[17px]">
            Review swap
          </h2>
        </button>

        <h2 className="mt-8 text-[13px] font-normal text-[#756C7E]">
          YOUR SWAP, AT A GLANCE
        </h2>

        <div className="mt-8 flex flex-col gap-4">
          <h1 className="text-[31px] font-bold break-words text-[#21162D]">
            {payText}
          </h1>

          <IoArrowDownSharp className="text-[#9C7ACE]" />

          <h2 className="text-[31px] font-bold break-words text-[#522A68]">
            {getText}
          </h2>
        </div>

        <div className="mt-8 min-h-57.5 w-full rounded-2xl bg-[#F6F3F8] p-6">
          <div className="flex flex-col gap-4">
            {reviewRows.map((row) => (
              <div key={row.label} className="flex justify-between gap-4">
                <h5 className="text-[13px] font-normal text-[#756C7E]">
                  {row.label}
                </h5>
                <p className="text-right text-[13px] font-medium text-[#21162D]">
                  {row.value}
                </p>
              </div>
            ))}

            <p className="text-[11px] font-normal text-[#756C7E]">{route}</p>
          </div>
        </div>

        <div className="mt-6 min-h-26.5 w-full rounded-2xl bg-[#F6F3F8] p-4">
          <div className="flex flex-col gap-2">
            <h5 className="text-[14px] font-semibold text-[#522A68]">
              A little clarity before you swap
            </h5>
            <p className="text-[12px] font-normal text-[#756C7E]">
              Prices can move before confirmation. The swap will fail if the
              minimum can’t be met. Network fees may still apply to failed
              transactions.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleConfirm}
          disabled={busy}
          aria-busy={busy}
          className="mt-8 h-13.5 w-full cursor-pointer rounded-[14px] bg-[#522A68] text-[15px] font-semibold text-white disabled:cursor-wait disabled:opacity-70"
        >
          {confirmLabel}
        </button>

        {insufficientMessage}
      </div>

      {/* ------------------------------ Desktop (900px and up) ------------------------------ */}
      <div className="hidden w-full max-w-[1208px] px-12 pt-9 pb-12 min-[900px]:block">
        <button
          type="button"
          onClick={onBack}
          disabled={busy}
          className="flex h-[52px] cursor-pointer items-center gap-2 rounded-xl bg-[#F6F3F8] px-5 text-[14px] font-semibold text-[#522A68] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <GoArrowLeft aria-hidden="true" />
          Back to swap
        </button>

        <h1 className="mt-[26px] text-[30px] leading-10 font-bold text-[#21162D]">
          Your swap, at a glance.
        </h1>

        {/* The left card is always 648px wide. The right column sits beside it
            from 1400px; below that it stacks. */}
        <div className={`mt-[26px] ${twoColGrid}`}>
          <section className={leftCardCls}>
            <p className="text-[11px] leading-4 text-[#756C7E] uppercase">
              YOUR SWAP, AT A GLANCE
            </p>

            <p className="mt-[30px] text-[40px] leading-none font-bold break-words text-[#21162D]">
              {payText}
            </p>

            <GoArrowDown
              aria-hidden="true"
              className="-ml-px mt-8 size-[25px] text-[#522A68]"
            />

            <p className="mt-[35px] text-[40px] leading-none font-bold break-words text-[#522A68]">
              {getText}
            </p>

            <p className="mt-[29px] text-[12px] leading-4 text-[#756C7E]">
              {route}
            </p>

            <div className="mt-5 rounded-2xl bg-[#F6F3F8] p-7">
              <h2 className="text-[15px] leading-[22px] font-semibold text-[#522A68]">
                A little clarity before you swap
              </h2>
              <p className="mt-2 text-[13px] leading-[19px] text-[#756C7E]">
                Prices can move before confirmation. The swap will fail if the
                minimum can’t be met. Network fees may still apply to failed
                transactions.
              </p>
            </div>

            <button
              type="button"
              onClick={handleConfirm}
              disabled={busy}
              aria-busy={busy}
              className="mt-5 flex h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#522A68] text-[14px] font-semibold text-white disabled:cursor-wait disabled:opacity-70"
            >
              {confirmLabel}
              {!busy && <GoArrowRight aria-hidden="true" />}
            </button>

            {insufficientMessage}
          </section>

          <div className={rightColCls}>
            <section className={`${cardCls} pb-[29px]`}>
              <h2 className="text-[18px] leading-7 font-semibold text-[#21162D]">
                Swap summary
              </h2>

              <div className="mt-[18px] flex flex-col gap-[21px]">
                {reviewRows.map((row) => (
                  <div key={row.label} className="flex justify-between gap-4">
                    <p className="text-[13px] leading-[18px] text-[#756C7E]">
                      {row.label}
                    </p>
                    <p className="text-right text-[13px] leading-[18px] font-medium text-[#21162D]">
                      {row.value}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      </div>
    </>
  );
};

/* ------------------------------ Swap complete ------------------------------ */

type SwapCompleteProps = {
  receipt: Receipt;
  onBack: () => void; // the back arrow on phones: back to a fresh swap
  onBackToWallet: () => void; // the Back to wallet buttons: back to Home
};

const SwapComplete = ({
  receipt,
  onBack,
  onBackToWallet,
}: SwapCompleteProps) => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(!completeWireframeShown);

  // The rows of the receipt on the Swap complete screen
  const receivedText = `${fmt(receipt.received, receipt.to.shownDp, 2)} ${receipt.to.symbol}`;
  const completeRows = [
    {
      label: "You paid",
      value: `${fmt(receipt.paid, receipt.from.inputDp, 2)} ${receipt.from.symbol}`,
    },
    { label: "You received", value: receivedText },
    { label: "Network fee", value: FEE_TEXT },
    { label: "Status", value: "Completed" },
  ];

  // Hides the wireframe after a moment
  useEffect(() => {
    if (!loading) return;
    const timer = setTimeout(() => {
      completeWireframeShown = true;
      setLoading(false);
    }, WIREFRAME_MS);
    return () => clearTimeout(timer);
  }, [loading]);

  if (loading) return <SwapCompleteWireframe />;

  return (
    <>
      {/* ------------------------ Mobile + tablet (below 900px) ------------------------ */}
      <div className="mx-auto w-full max-w-[520px] p-6 pb-8 max-[321px]:px-4 min-[900px]:hidden">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="flex cursor-pointer items-center gap-3"
        >
          <img src={back} alt="" />

          <h1 className="text-[17px] font-semibold text-[#21162D]">
            Swap complete
          </h1>
        </button>

        <img src={mark} alt="" className="mx-auto mt-13 size-24" />

        <h2 className="mt-9 text-center text-[30px] leading-9 font-bold text-[#21162D] max-[321px]:text-[26px]">
          A fresh balance.
        </h2>

        <p className="mt-5 text-center text-[34px] leading-10 font-bold break-words text-[#522A68] max-[321px]:text-[28px]">
          +{receivedText}
        </p>

        <p className="mt-4 text-center text-[14px] leading-5 font-normal text-[#756C7E]">
          Your swap is complete on Base.
        </p>

        {/* The receipt */}
        <section className="mt-[54px] w-full rounded-2xl bg-[#F6F3F8] px-4 pt-[18px] pb-5">
          <div className="flex flex-col gap-5">
            {completeRows.map((row) => (
              <div key={row.label} className="flex justify-between gap-4">
                <p className="text-[13px] leading-[18px] font-normal text-[#756C7E]">
                  {row.label}
                </p>
                <p className="text-right text-[13px] leading-[18px] font-medium text-[#21162D]">
                  {row.value}
                </p>
              </div>
            ))}
          </div>
        </section>

        <p className="mt-11 text-center text-[13px] leading-[18px] font-normal text-[#756C7E]">
          Your new asset is in your wallet.
        </p>

        {/* Figma: On click · Navigate to Wallet home · Dissolve · Ease out · 180ms */}
        <button
          type="button"
          onClick={onBackToWallet}
          className="mt-16 h-13.5 w-full cursor-pointer rounded-[14px] bg-[#522A68] text-[15px] font-semibold text-white hover:bg-[#431F57]"
        >
          Back to wallet
        </button>
      </div>

      {/* ------------------------------ Desktop (900px and up) ------------------------------ */}
      <div className="hidden w-full max-w-[1208px] px-12 pt-9 pb-12 min-[900px]:block">
        {/* Figma: On click · Navigate to Wallet home · Dissolve · Ease out · 180ms */}
        <button
          type="button"
          onClick={onBackToWallet}
          className="flex h-[52px] cursor-pointer items-center gap-2 rounded-xl bg-[#F6F3F8] px-5 text-[14px] font-semibold text-[#522A68]"
        >
          <GoArrowLeft aria-hidden="true" />
          Back to wallet
        </button>

        <h1 className="mt-[26px] text-[32px] leading-10 font-bold text-[#21162D]">
          Swap complete
        </h1>

        {/* The left card is always 648px wide, like the other swap screens. The
            right column sits beside it from 1400px; below that it stacks. */}
        <div className={`mt-[26px] ${twoColGrid}`}>
          {/* The result */}
          <section className={leftCardCls}>
            <img src={mark} alt="" className="size-[72px]" />

            <h2 className="mt-[22px] text-[32px] leading-10 font-bold text-[#21162D]">
              A fresh balance.
            </h2>

            <p className="mt-[31px] text-[40px] leading-none font-bold break-words text-[#522A68]">
              +{receivedText}
            </p>

            <p className="mt-[29px] text-[14px] leading-5 text-[#756C7E]">
              Your swap is complete on Base.
            </p>

            <button
              type="button"
              onClick={onBackToWallet}
              className="mt-5 flex h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#522A68] text-[14px] font-semibold text-white hover:bg-[#431F57]"
            >
              Back to wallet
              <GoArrowRight aria-hidden="true" />
            </button>
          </section>

          {/* The receipt, the note and View activity */}
          <div className={rightColCls}>
            <section className={cardCls}>
              <h2 className="text-[18px] leading-7 font-semibold text-[#21162D]">
                Your swap receipt
              </h2>

              <div className="mt-[18px] flex flex-col gap-[21px]">
                {completeRows.map((row) => (
                  <div key={row.label} className="flex justify-between gap-4">
                    <p className="text-[13px] leading-[18px] text-[#756C7E]">
                      {row.label}
                    </p>
                    <p className="text-right text-[13px] leading-[18px] font-medium text-[#21162D]">
                      {row.value}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-2xl bg-[#F6F3F8] p-7">
              <h2 className="text-[15px] leading-[22px] font-semibold text-[#522A68]">
                Meet your new balance
              </h2>
              <p className="mt-[7px] text-[14px] leading-5 text-[#756C7E]">
                Your new asset is in your wallet.
              </p>
            </section>

            <button
              type="button"
              // TODO: point this at your activity page
              onClick={() => navigate("/activity")}
              className="flex h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#F6F3F8] text-[14px] font-semibold text-[#522A68] hover:bg-[#EFEAF3]"
            >
              View activity
              <GoArrowRight aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </>
  );
};

/* ---------------------------------- Swap ---------------------------------- */

const Swap = ({ onBack, onBackToWallet, available, onSwapped }: SwapProps) => {
  const [step, setStep] = useState<SwapStep>(1);

  // The swap itself: what is held, what is paid, and what for
  const [balances, setBalances] = useState<Balances>(() =>
    loadBalances(available),
  );
  const [fromSym, setFromSym] = useState<Sym>("USDC");
  const [toSym, setToSym] = useState<Sym>("ETH");
  const [amountStr, setAmountStr] = useState("100.00");
  const [slippage, setSlippage] = useState(DEFAULT_SLIPPAGE);
  const [picker, setPicker] = useState<"from" | "to" | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [receipt, setReceipt] = useState<Receipt | null>(null);

  const from = TOKENS[fromSym];
  const to = TOKENS[toSym];
  const amount = toAmount(amountStr);
  const { out, min } = getQuote(from, to, amount, slippage);

  // The desktop top bar (in AppLayout) shows the name of the current screen
  const layout = useOutletContext<LayoutContext | undefined>();
  const setTitle = layout?.setTitle;
  useEffect(() => {
    setTitle?.(
      step === 1 ? "Swap crypto" : step === 2 ? "Review swap" : "Swap complete",
    );
  }, [step, setTitle]);

  // "Getting best price…" for a moment whenever the amount or a token changes
  // (not when the screen first opens: the starting quote is already there)
  const quotedFor = useRef(`${fromSym}|${toSym}|${amountStr}`);
  useEffect(() => {
    const key = `${fromSym}|${toSym}|${amountStr}`;
    if (key === quotedFor.current) return;
    quotedFor.current = key;

    if (toAmount(amountStr) <= 0) {
      setQuoting(false);
      return;
    }
    setQuoting(true);
    const timer = setTimeout(() => setQuoting(false), QUOTE_MS);
    return () => clearTimeout(timer);
  }, [fromSym, toSym, amountStr]);

  // Goes to another screen of the flow with the dissolve
  const goTo = (next: SwapStep) =>
    dissolve(() => {
      setStep(next);
      window.scrollTo(0, 0);
    });

  // The Review swap buttons (mobile and desktop). Figma: On click · Navigate
  // to "Review swap" · Dissolve · Ease out · 200ms
  const reviewSwap = () => goTo(2);

  // The amount box
  const changeAmount = (raw: string) =>
    setAmountStr(cleanAmount(raw, from.inputDp));

  // The Max button: everything of the token (for USDC, keeping the fee back)
  const useMax = () => {
    const room =
      fromSym === "USDC"
        ? Math.max(0, balances.USDC - SWAP_FEE)
        : balances[fromSym];
    const f = 10 ** from.inputDp;
    setAmountStr(toInput(Math.floor(room * f) / f, from.inputDp));
  };

  // The arrow between the boxes: the tokens trade places, and what you were
  // going to receive becomes what you pay
  const flip = () => {
    const nextFrom = TOKENS[toSym];
    setFromSym(toSym);
    setToSym(fromSym);
    if (out > 0) setAmountStr(toInput(out, nextFrom.inputDp));
  };

  // A token was chosen in the list. Choosing the token that is already on the
  // other side swaps the two.
  const pickToken = (side: "from" | "to", sym: Sym) => {
    let nextFrom = fromSym;
    let nextTo = toSym;
    if (side === "from") {
      if (sym === toSym) nextTo = fromSym;
      nextFrom = sym;
    } else {
      if (sym === fromSym) nextFrom = toSym;
      nextTo = sym;
    }
    setFromSym(nextFrom);
    setToSym(nextTo);
    setAmountStr((s) => cleanAmount(s, TOKENS[nextFrom].inputDp));
    setPicker(null);
  };

  // The swap went through: the balances change and the next screen opens
  const finishSwap = () => {
    const next: Balances = { ...balances };
    next[fromSym] = round(Math.max(0, next[fromSym] - amount), 12);
    next[toSym] = round(next[toSym] + out, 12);
    next.USDC = round(Math.max(0, next.USDC - SWAP_FEE), 12);

    setBalances(next);
    saveBalances(next);
    setReceipt({ from, to, paid: amount, received: out });
    onSwapped?.({
      from: fromSym,
      to: toSym,
      paid: amount,
      received: out,
      fee: SWAP_FEE,
      balances: { ...next },
    });
    goTo(3);
  };

  /* ---------------------------- Screen 1: the swap --------------------------- */
  if (step === 1) {
    const problem =
      amount > 0 ? balanceProblem(balances, fromSym, amount) : null;
    const tooSmall = amount > 0 && out <= 0;

    // What the main button says, and whether it can be used
    const ready = amount > 0 && !tooSmall && !problem && !quoting;
    const buttonLabel =
      amount <= 0
        ? "Enter an amount"
        : tooSmall
          ? "Amount too small"
          : problem === "funds"
            ? `Insufficient ${fromSym} balance`
            : problem === "fee"
              ? "Not enough USDC for the fee"
              : quoting
                ? "Getting best price…"
                : "Review swap";

    const availableText = `Available: ${fmt(balances[fromSym], from.shownDp, 0, false)} ${fromSym}`;
    const outText = amount > 0 ? fmt(out, to.shownDp, 2) : "0.00";
    const dim = amount <= 0 || quoting ? "opacity-50" : "";
    const rate = `1 ${toSym} = ${fmtRate(to.price / from.price)} ${fromSym}`;
    const maxDisabled = balances[fromSym] <= 0;

    const amountInput = (cls: string) => (
      <input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        spellCheck={false}
        placeholder="0.00"
        value={amountStr}
        onChange={(e) => changeAmount(e.target.value)}
        aria-label={`Amount of ${fromSym} to pay`}
        className={`min-w-0 flex-1 bg-transparent p-0 outline-none placeholder:text-[#B8AFC2] ${cls}`}
      />
    );

    const maxButton = (
      <button
        type="button"
        onClick={useMax}
        disabled={maxDisabled}
        className="cursor-pointer rounded-md bg-white px-2 text-[12px] font-semibold text-[#522A68] hover:bg-[#EFEAF3] disabled:cursor-not-allowed disabled:opacity-50"
      >
        Max
      </button>
    );

    return (
      <>
        {/* ------------------------ Mobile + tablet (below 900px) ------------------------ */}
        <div className="mx-auto w-full max-w-[520px] p-6 pb-8 max-[321px]:px-4 min-[900px]:hidden">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back"
              className="cursor-pointer"
            >
              <img src={back} alt="" />
            </button>

            <h2 className="text-[17px] font-semibold text-[#21162D]">
              Swap crypto
            </h2>
          </div>

          <h4 className="mt-9 text-[13px] font-normal text-[#756C7E]">
            SIMPLE SWAPS · BASE NETWORK
          </h4>

          {/* You pay */}
          <div className="mt-8 w-full rounded-[20px] bg-[#F6F3F8] px-4 pt-4 pb-4">
            <h4 className="text-[13px] font-normal text-[#756C7E]">You pay</h4>

            <div className="mt-4 flex items-center justify-between gap-3">
              {amountInput(
                "text-[36px] leading-[48px] font-semibold text-[#21162D] max-[321px]:text-[30px]",
              )}
              <TokenButton
                token={from}
                label="You pay"
                onClick={() => setPicker("from")}
              />
            </div>

            <div className="mt-[11px] flex items-center justify-between gap-3 text-[12px] font-normal text-[#756C7E]">
              <p>{availableText}</p>
              {maxButton}
            </div>
          </div>

          {/* The swap direction arrow (your picture). Tap it to switch the tokens. */}
          <button
            type="button"
            onClick={flip}
            aria-label="Switch tokens"
            className="mx-auto my-3 block size-12 cursor-pointer"
          >
            <img src={swap} alt="" className="size-12" />
          </button>

          {/* You receive */}
          <div className="w-full rounded-[20px] bg-[#F6F3F8] px-4 pt-4 pb-2.5">
            <h4 className="text-[13px] font-normal text-[#756C7E]">
              You receive · estimated
            </h4>

            <div className="mt-4 flex items-center justify-between gap-3">
              <p
                aria-live="polite"
                className={`min-w-0 flex-1 truncate text-[36px] leading-[48px] font-semibold text-[#21162D] transition-opacity max-[321px]:text-[30px] ${dim}`}
              >
                {outText}
              </p>
              <TokenButton
                token={to}
                label="You receive"
                onClick={() => setPicker("to")}
              />
            </div>

            <p className="mt-1 text-[12px] font-normal text-[#756C7E]">
              {to.name} on Base
            </p>
          </div>

          {/* Quote */}
          <div className="mt-[25px] w-full rounded-[20px] bg-[#F6F3F8] px-4 pt-4 pb-2.5">
            <div className="flex flex-col gap-[14.5px]">
              <div className="flex justify-between gap-4">
                <h5 className="text-[13px] font-normal text-[#756C7E]">
                  Example rate
                </h5>
                <p className="text-right text-[13px] font-medium text-[#21162D]">
                  {rate}
                </p>
              </div>

              <div className="flex h-[19.5px] items-center justify-between gap-4">
                <h5 className="text-[13px] font-normal text-[#756C7E]">
                  Slippage tolerance
                </h5>
                <SlippagePicker
                  value={slippage}
                  onChange={setSlippage}
                  idleBg="bg-white"
                />
              </div>

              <div className="flex justify-between gap-4">
                <h5 className="text-[13px] font-normal text-[#756C7E]">
                  Network fee
                </h5>
                <p className="text-right text-[13px] font-medium text-[#21162D]">
                  {FEE_TEXT}
                </p>
              </div>
            </div>
          </div>

          <p className="mt-[38px] text-[13px] font-normal text-[#756C7E]">
            Illustrative quote · Not a live market price.
          </p>

          {/* Button: sits right under the note, not pushed to the bottom */}
          <button
            type="button"
            onClick={reviewSwap}
            disabled={!ready}
            className={`mt-10 h-13.5 w-full cursor-pointer rounded-[14px] bg-[#522A68] text-[15px] font-semibold text-white ${disabledBtnCls}`}
          >
            {buttonLabel}
          </button>
        </div>

        {/* ------------------------------ Desktop (900px and up) ------------------------------ */}
        <div className="hidden w-full max-w-[1208px] px-12 pt-9 pb-12 min-[900px]:block">
          <button
            type="button"
            onClick={onBack}
            className="flex h-[52px] cursor-pointer items-center gap-2 rounded-xl bg-[#F6F3F8] px-5 text-[14px] font-semibold text-[#522A68]"
          >
            <GoArrowLeft aria-hidden="true" />
            Back to wallet
          </button>

          <h1 className="mt-[26px] text-[32px] leading-10 font-bold text-[#21162D]">
            Simple swaps. More possibilities.
          </h1>

          {/* The left card is always 648px wide (boxes inside: 590px). The
              right column sits beside it from 1400px; below that it stacks. */}
          <div className={`mt-[26px] ${twoColGrid}`}>
            <section className={leftCardCls}>
              <p className="text-[11px] leading-4 font-bold tracking-wide text-[#522A68] uppercase">
                SIMPLE SWAPS · BASE NETWORK
              </p>

              {/* You pay */}
              <div className="mt-5 flex h-40 flex-col rounded-2xl bg-[#F6F3F8] p-7">
                <div className="flex h-[19.5px] items-center justify-between gap-4 text-[13px]">
                  <p className="text-[#756C7E]">You pay</p>
                  <TokenButton
                    desktop
                    token={from}
                    label="You pay"
                    onClick={() => setPicker("from")}
                  />
                </div>

                <div className="mt-3.5 flex h-10">
                  {amountInput(
                    "text-[40px] leading-none font-bold text-[#21162D]",
                  )}
                </div>

                <div className="mt-3 flex items-center justify-between gap-3 text-[12px] text-[#756C7E]">
                  <p>{availableText}</p>
                  {maxButton}
                </div>
              </div>

              {/* The arrow between the boxes. Click it to switch the tokens. */}
              <button
                type="button"
                onClick={flip}
                aria-label="Switch tokens"
                className="mx-auto my-[19.5px] flex size-9 cursor-pointer items-center justify-center rounded-full text-[#522A68] hover:bg-[#F6F3F8]"
              >
                <GoArrowDown aria-hidden="true" className="size-5" />
              </button>

              {/* You receive */}
              <div className="flex h-40 flex-col rounded-2xl bg-[#F6F3F8] p-7">
                <div className="flex h-[19.5px] items-center justify-between gap-4 text-[13px]">
                  <p className="text-[#756C7E]">You receive · estimated</p>
                  <TokenButton
                    desktop
                    token={to}
                    label="You receive"
                    onClick={() => setPicker("to")}
                  />
                </div>

                <p
                  aria-live="polite"
                  className={`mt-3.5 h-10 truncate text-[40px] leading-none font-bold text-[#522A68] transition-opacity ${dim}`}
                >
                  {outText}
                </p>

                <p className="mt-3 text-[12px] text-[#756C7E]">
                  {to.name} on Base
                </p>
              </div>

              <button
                type="button"
                onClick={reviewSwap}
                disabled={!ready}
                className={`mt-5 flex h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#522A68] text-[14px] font-semibold text-white ${disabledBtnCls}`}
              >
                {buttonLabel}
                {ready && <GoArrowRight aria-hidden="true" />}
              </button>
            </section>

            {/* The quote and the reminder */}
            <div className={rightColCls}>
              <section className={cardCls}>
                <h2 className="text-[18px] leading-6 font-semibold text-[#21162D]">
                  Your quote
                </h2>

                <div className="mt-6 flex flex-col gap-[21px]">
                  <div className="flex justify-between gap-4">
                    <p className="text-[13px] leading-[18px] text-[#756C7E]">
                      Example rate
                    </p>
                    <p className="text-right text-[13px] leading-[18px] font-medium text-[#21162D]">
                      {rate}
                    </p>
                  </div>

                  <div className="flex h-[18px] items-center justify-between gap-4">
                    <p className="text-[13px] leading-[18px] text-[#756C7E]">
                      Slippage tolerance
                    </p>
                    <SlippagePicker
                      value={slippage}
                      onChange={setSlippage}
                      idleBg="bg-[#F6F3F8]"
                    />
                  </div>

                  <div className="flex justify-between gap-4">
                    <p className="text-[13px] leading-[18px] text-[#756C7E]">
                      Network fee
                    </p>
                    <p className="text-right text-[13px] leading-[18px] font-medium text-[#21162D]">
                      {FEE_TEXT}
                    </p>
                  </div>

                  <p className="text-[11px] leading-4 text-[#756C7E]">
                    Illustrative quote · Not a live market price.
                  </p>
                </div>
              </section>

              <section className="rounded-2xl bg-[#F6F3F8] p-7">
                <h2 className="text-[15px] leading-[22px] font-semibold text-[#522A68]">
                  Know before you swap
                </h2>
                <p className="mt-2 text-[14px] leading-[19px] text-[#756C7E]">
                  Review the network, fees, and minimum received before
                  confirming.
                </p>
              </section>
            </div>
          </div>
        </div>

        {/* The token list. Both layouts above share it, so it is drawn once. */}
        {picker && (
          <TokenPicker
            title={picker === "from" ? "You pay" : "You receive"}
            selected={picker === "from" ? fromSym : toSym}
            balances={balances}
            onSelect={(sym) => pickToken(picker, sym)}
            onClose={() => setPicker(null)}
          />
        )}
      </>
    );
  }

  /* ------------------------- Screen 3: Swap complete ------------------------- */
  // The screen "Confirm swap" opens (when the balance covers the swap).
  // Its Back to wallet buttons use onBackToWallet (Dissolve · Ease out · 180ms).
  // The back arrow starts a fresh swap: the one that just happened is done, so
  // going back to Review swap would let it be confirmed twice.
  if (step === 3 && receipt) {
    return (
      <SwapComplete
        receipt={receipt}
        onBack={() => {
          setAmountStr("");
          goTo(1);
        }}
        onBackToWallet={onBackToWallet ?? onBack}
      />
    );
  }

  /* ------------------------- Screen 2: Review swap -------------------------- */
  return (
    <ReviewSwap
      from={from}
      to={to}
      amount={amount}
      out={out}
      min={min}
      slippage={slippage}
      balances={balances}
      onBack={() => goTo(1)}
      onConfirmed={finishSwap}
    />
  );
};

export default Swap;
