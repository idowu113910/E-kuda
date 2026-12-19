import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import { useNavigate, useOutletContext } from "react-router-dom";
import { HiPlusSm } from "react-icons/hi";
import { GoArrowLeft, GoArrowRight, GoArrowUpRight } from "react-icons/go";
import { HiMiniArrowDownLeft } from "react-icons/hi2";
import { IoIosArrowRoundForward } from "react-icons/io";
import swap from "../assets/swap.svg";
import USD from "../assets/USD coin.svg";
import ethe from "../assets/Ethereum.svg";
import back from "../assets/back.svg";
import type { LayoutContext } from "../layout/AppLayout";
import check from "../assets/checkbox.svg";
import { RxArrowTopRight } from "react-icons/rx";
import ReviewTransfer from "./ReviewTransfer";
import Receive, { ReceiveWireframe } from "./Receive";
import Swap, { SwapWireframe } from "./Swap";
import Usdc from "./Usdc";

// Figma interaction: Dissolve · Ease out · 200ms
const DISSOLVE_MS = 200;
const DISSOLVE_EASING = "ease-out";

// The "Back to wallet" buttons on the Swap complete screen use a slightly
// faster dissolve. Figma: On click · Navigate to Wallet home · Dissolve ·
// Ease out · 180ms
const BACK_TO_WALLET_MS = 180;

// Sets the timing of the next dissolve. It is written every time, so each
// dissolve can have its own duration, and the animation never depends on a
// CSS file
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

// When a screen is left with the browser's back (history.back), the screen
// changes later, in the popstate listener. This remembers which duration that
// dissolve should use.
let pendingDissolveMs: number | undefined;

// Crossfades from the current screen to the next one. Every screen change on
// this page goes through it, including "Continue with Tobi" and "Back to wallet".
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

// The screens of this page. They all live on the same route (/home): moving
// between them only changes what is shown, not the address.
type Screen =
  | "home"
  | "addMoney"
  | "topUp"
  | "send"
  | "sendReview"
  | "reviewTransfer"
  | "receive"
  | "swap"
  | "usdc";

// Reads the screen from the browser's history state, so a refresh stays on it
const readScreen = (state: { homeScreen?: string } | null): Screen =>
  state?.homeScreen === "addMoney" ||
  state?.homeScreen === "topUp" ||
  state?.homeScreen === "send" ||
  state?.homeScreen === "sendReview" ||
  state?.homeScreen === "reviewTransfer" ||
  state?.homeScreen === "receive" ||
  state?.homeScreen === "swap" ||
  state?.homeScreen === "usdc"
    ? state.homeScreen
    : "home";

// Figma variable: the USDC balance. It lives outside the component, so it
// survives moving between pages and resets on a browser refresh (like a Figma
// prototype restarting). "Confirm top-up" sets it.
let walletUsdc = 1250;

// The exchange rate (illustrative: the screen says "Not a live exchange rate")
const NGN_PER_USDC = 1500;

// Figma variable: the Kuda NGN balance a top-up is paid from. Like walletUsdc
// it lives outside the component and resets on a browser refresh. Sample
// figure: replace it with the real balance from your backend.
let walletNgn = 500_000;

// The rules for the amount typed on the Add Money screen (in naira)
const MIN_TOPUP_NGN = NGN_PER_USDC; // 1 USDC
const MAX_TOPUP_NGN = 5_000_000;
const MAX_TOPUP_DIGITS = 9; // the most digits the box takes

// The quick amounts under the box (tap one to fill it in)
const TOPUP_QUICK = [50_000, 100_000, 250_000];

// What the box holds when the screen opens (digits only). Empty = nothing
// typed yet. Put "150000" here to open with ₦150,000 filled in, like the design.
const START_TOPUP = "";

// How long "Processing…" shows after Confirm, before the Money added screen
// (milliseconds)
const TOPUP_PROCESS_MS = 1600;

const fmtNumber = (n: number) => n.toLocaleString("en-US");
const ngnText = (n: number) => `₦${fmtNumber(n)}`;
const fmtMoney = (n: number) =>
  n.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

// How much USDC a naira amount buys, rounded down to the cent
const usdcFor = (ngn: number) => Math.floor((ngn / NGN_PER_USDC) * 100) / 100;

// A finished top-up, shown on the Money added screen. Until one is made (for
// example after a refresh on that screen) the sample from the design shows.
type TopUp = { ngn: number; usdc: number; ref: string };
const SAMPLE_TOPUP: TopUp = { ngn: 150_000, usdc: 100, ref: "KD-000184" };
let lastTopUp: TopUp = SAMPLE_TOPUP;
let topUpCount = 0;
// KD-000185, KD-000186 ... for each top-up made on this page
const nextReference = () => {
  topUpCount += 1;
  return `KD-${String(184 + topUpCount).padStart(6, "0")}`;
};

// The two coins in the wallet. `id` tells the rows apart: the USD Coin row is
// the one that opens the USDC screen.
const getAssets = (usdc: number) => [
  {
    id: "usdc",
    icon: USD,
    name: "USD Coin",
    network: "USDC · Base",
    amount: `${fmtNumber(usdc)} USDC`,
    value: `$${fmtMoney(usdc)}`,
  },
  {
    id: "eth",
    icon: ethe,
    name: "Ethereum",
    network: "ETH · Base",
    amount: "0 ETH",
    value: "$0.00",
  },
];

// The rows of the quote on the Add Money screen
const QUOTE = [
  { label: "Exchange rate", value: "₦1,500 / USDC" },
  { label: "Payment method", value: "Kuda NGN balance" },
  { label: "Processing fee", value: "₦0.00" },
];

// The rows of the "Top-up details" card on the Money added screen
const getTopUpDetails = (t: TopUp) => [
  { label: "You paid", value: `₦${fmtMoney(t.ngn)}` },
  { label: "You received", value: `${fmtMoney(t.usdc)} USDC` },
  { label: "Status", value: "Completed" },
  { label: "Reference", value: t.ref },
];

/* --------------------------------- Send flow -------------------------------- */

// The network every transfer goes over
const NETWORK = "Base";

// Someone you can send to: either one of the saved recipients below, or a
// wallet address that was typed or pasted
type Recipient = {
  id: string;
  name: string; // shown as "To ..." on the next screens
  firstName: string; // shown on the Continue button
  address: string; // the full wallet address
  saved: boolean;
};

// The saved recipients. Sample data: replace with the real ones from your
// backend. Add more objects here and they appear as extra rows on the Send to
// screen (the address has to be a full address: 0x and 40 letters or numbers).
const SAVED_RECIPIENTS: Recipient[] = [
  {
    id: "tobi",
    name: "Tobi Adeyemi",
    firstName: "Tobi",
    address: "0x7a2D94A0c10C9Bf8E24552bA6670D3e6F1209b4F",
    saved: true,
  },
];

// A wallet address on Base: 0x followed by 40 letters (a-f) or numbers
const ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/;

const ADDRESS_ERROR =
  "Enter a valid Base wallet address: 0x followed by 40 letters or numbers (42 characters in all).";

// "0x7a2D94A0c10C9Bf8E24552bA6670D3e6F1209b4F" -> "0×7a2D…9b4F" (the × is from
// your design. It is only for showing: the full address is what gets used.)
const shortAddress = (address: string) =>
  address.length > 12
    ? `0×${address.slice(2, 6)}…${address.slice(-4)}`
    : address;

// The three steps listed in the "Your transfer" card on the desktop Send screen
const SEND_STEPS = [
  "Choose your recipient",
  "Enter an amount",
  "Review & send",
];

// The rows of the "Transfer summary" card (used by the next screen)
const getSendSummary = (recipientName: string) => [
  { label: "Recipient", value: recipientName },
  { label: "Network", value: NETWORK },
  { label: "Network fee estimate", value: "0.02 USDC" },
];

// Shared look of the cards on desktop
const cardCls = "rounded-2xl border border-[#EDE9F1] bg-white p-7";

// The two-column layout of the Add Money, Money added, Send to and Send amount
// screens on desktop. It is the same layout as the first Swap screen: the
// content starts at the left, the left card is always 648px wide (so the boxes
// inside it are exactly 590px: 648 minus 2 x 28px padding minus 2 x 1px
// border), and from 1400px the right column sits next to it. Below 1400px the
// cards stack and keep the same width.
const twoColGrid =
  "grid gap-6 min-[1400px]:grid-cols-[648px_minmax(0,1fr)] min-[1400px]:items-start";
const leftCardCls = `${cardCls} w-full max-w-[648px]`;
const rightColCls =
  "flex w-full max-w-[648px] flex-col gap-5 min-[1400px]:max-w-none";

// The look of a main button that can't be used yet
const disabledBtnCls =
  "disabled:cursor-not-allowed disabled:bg-[#E4DCEB] disabled:text-[#8F849A]";

// How long the wireframe stays on screen (milliseconds)
const WIREFRAME_MS = 1200;

// Lives outside the component, so it resets on a browser refresh but not when
// you move between pages. That way the wireframe shows on refresh only.
let wireframeShown = false;

/* ------------------------------- Wireframes ------------------------------- */

const Bar = ({ className = "" }: { className?: string }) => (
  <div className={`rounded-[3px] bg-[#D9D9D9] ${className}`} />
);

const Box = ({ className = "" }: { className?: string }) => (
  <div className={`rounded-2xl bg-[#F0F0F0] ${className}`} />
);

/* ------------------------------- Naira input ------------------------------ */

// The amount box on the Add Money screen. It holds digits only ("150000") and
// shows them with commas as you type ("150,000"). The cursor stays where you
// were typing, even when a comma is added or removed in front of it.
const NairaInput = ({
  id,
  digits,
  onChange,
  readOnly,
  invalid,
  describedBy,
  className,
}: {
  id: string;
  digits: string;
  onChange: (digits: string) => void;
  readOnly?: boolean;
  invalid?: boolean;
  describedBy?: string;
  className: string;
}) => {
  const ref = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null); // digits in front of the cursor
  const shown = digits === "" ? "" : fmtNumber(Number(digits));

  // After the commas are redrawn, puts the cursor back after the same digit
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || caret.current === null || document.activeElement !== el) return;
    let pos = 0;
    if (caret.current > 0) {
      let seen = 0;
      pos = shown.length;
      for (let i = 0; i < shown.length; i++) {
        if (/\d/.test(shown[i])) seen++;
        if (seen === caret.current) {
          pos = i + 1;
          break;
        }
      }
    }
    el.setSelectionRange(pos, pos);
    caret.current = null;
  });

  return (
    <input
      ref={ref}
      id={id}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      placeholder="0"
      value={shown}
      readOnly={readOnly}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      onChange={(e) => {
        const raw = e.target.value;
        const before = raw
          .slice(0, e.target.selectionStart ?? raw.length)
          .replace(/\D/g, "")
          .replace(/^0+/, "");
        const next = raw
          .replace(/\D/g, "")
          .replace(/^0+/, "")
          .slice(0, MAX_TOPUP_DIGITS);
        caret.current = Math.min(before.length, next.length);
        onChange(next);
      }}
      className={`min-w-0 flex-1 bg-transparent p-0 outline-none placeholder:text-[#B8AFC2] ${className}`}
    />
  );
};

// Loading placeholder for the Home, Add Money, Money added, Send to and Send
// amount screens. It uses the same sizes and spacing as the real screens, so
// nothing jumps when they appear. (Review transfer has its own wireframe
// inside ReviewTransfer.tsx.)
const HomeWireframe = ({ screen }: { screen: Screen }) => (
  <div
    role="status"
    aria-busy="true"
    className="animate-pulse motion-reduce:animate-none"
  >
    <span className="sr-only">Loading</span>

    {screen === "sendReview" ? (
      <>
        {/* ------------------- Send amount · mobile + tablet ------------------- */}
        <div className="mx-auto w-full max-w-[520px] p-6 max-[321px]:px-4 min-[900px]:hidden">
          <div className="flex items-center gap-3">
            <Box className="size-[38px] shrink-0 rounded-xl" />
            <Bar className="h-[9px] w-28" />
          </div>

          <Box className="mt-[31px] h-18 w-full" />

          <div className="flex flex-col items-center">
            <div className="mt-[45px] flex h-5 items-center justify-center">
              <Bar className="h-[7px] w-20" />
            </div>

            <div className="mt-[32px] flex h-[52px] items-center justify-center max-[321px]:h-11">
              <Bar className="h-10 w-40 max-[321px]:h-8" />
            </div>

            <div className="mt-[21px] flex h-5 items-center justify-center">
              <Bar className="h-[7px] w-28" />
            </div>
          </div>

          <div className="mt-[47px] flex h-[19.5px] items-center">
            <Bar className="h-[7px] w-[45%]" />
          </div>

          <div className="mt-[26px] flex h-[19.5px] items-center">
            <Bar className="h-[7px] w-[60%]" />
          </div>

          <div className="mt-[9px] flex h-[18px] items-center">
            <Bar className="h-[6px] w-[65%]" />
          </div>

          <Box className="mt-[34px] h-26 w-full" />

          <div className="mt-[42px] flex h-[19.5px] items-center">
            <Bar className="h-[7px] w-[55%]" />
          </div>

          <Bar className="mt-[36px] h-13.5 w-full rounded-[14px]" />
        </div>

        {/* ----------------------- Send amount · desktop ----------------------- */}
        <div className="hidden w-full max-w-[1208px] px-12 pt-9 pb-12 min-[900px]:block">
          <Box className="h-[52px] w-[94px] rounded-xl" />

          <div className="mt-[26px] flex h-10 items-center">
            <Bar className="h-8 w-[min(310px,70%)]" />
          </div>

          <div className={`mt-[26px] ${twoColGrid}`}>
            <Box className="h-[568px] w-full max-w-[648px]" />

            <div className={rightColCls}>
              <Box className="h-[201px] w-full" />
              <Box className="h-[105px] w-full" />
            </div>
          </div>
        </div>
      </>
    ) : screen === "send" ? (
      <>
        {/* -------------------- Send to · mobile + tablet -------------------- */}
        <div className="mx-auto w-full max-w-[520px] p-6 max-[321px]:px-4 min-[900px]:hidden">
          <div className="flex items-center gap-3">
            <Box className="size-[38px] shrink-0 rounded-xl" />
            <Bar className="h-[9px] w-20" />
          </div>

          <div className="mt-10 flex h-[40.5px] items-center max-[321px]:h-[33px]">
            <Bar className="h-6 w-[85%] max-[321px]:h-5" />
          </div>

          <div className="mt-[13px] flex h-[19.5px] items-center">
            <Bar className="h-[7px] w-[75%]" />
          </div>

          <Box className="mt-[41px] h-21 w-full" />

          <div className="mt-11 flex h-[16.5px] items-center">
            <Bar className="h-[6px] w-28" />
          </div>

          <Box className="mt-5.5 h-22 w-full" />

          <Box className="mt-[59px] h-29.5 w-full" />

          <Bar className="mt-[82px] h-13.5 w-full rounded-[14px]" />
        </div>

        {/* ------------------------- Send to · desktop ------------------------- */}
        <div className="hidden w-full max-w-[1208px] px-12 pt-9 pb-12 min-[900px]:block">
          <Box className="h-[52px] w-[155px] rounded-xl" />

          <div className="mt-[26px] flex h-10 items-center">
            <Bar className="h-8 w-[min(361px,70%)]" />
          </div>

          <div className={`mt-[26px] ${twoColGrid}`}>
            <Box className="h-[459px] w-full max-w-[648px]" />

            <div className={rightColCls}>
              <Box className="h-[161px] w-full" />
              <Box className="h-[194px] w-full" />
            </div>
          </div>
        </div>
      </>
    ) : screen === "topUp" ? (
      <>
        {/* ----------------- Money added · mobile + tablet ----------------- */}
        <div className="mx-auto w-full max-w-[520px] p-6 max-[321px]:px-4 min-[900px]:hidden">
          <div className="flex items-center gap-3">
            <Box className="size-[38px] shrink-0 rounded-xl" />
            <Bar className="h-[9px] w-28" />
          </div>

          <div className="mt-18 flex flex-col items-center">
            <div className="size-24 rounded-full bg-[#F0F0F0]" />
            <Bar className="mt-5 h-7 w-[70%]" />
            <Bar className="mt-3 h-8 w-[50%]" />
            <Bar className="mt-2 h-[7px] w-[45%]" />
          </div>

          <Box className="mt-10 h-39.5 w-full" />

          <Bar className="mt-12 h-[7px] w-[60%]" />

          <Bar className="mt-20 h-13.5 w-full rounded-[14px]" />
        </div>

        {/* ------------------------ Money added · desktop ------------------------ */}
        <div className="hidden w-full max-w-[1208px] px-12 pt-9 pb-12 min-[900px]:block">
          <Box className="h-[52px] w-[103px] rounded-xl" />

          <div className="mt-[26px] flex h-10 items-center">
            <Bar className="h-8 w-[min(310px,70%)]" />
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
      </>
    ) : screen === "addMoney" ? (
      <>
        {/* ------------------ Add Money · mobile + tablet ------------------ */}
        <div className="mx-auto w-full max-w-[520px] p-6 max-[321px]:px-4 min-[900px]:hidden">
          <div className="flex items-center gap-3">
            <Box className="size-[38px] shrink-0 rounded-xl" />
            <Bar className="h-[9px] w-24" />
          </div>

          <div className="mt-12 flex h-[19.5px] items-center">
            <Bar className="h-[7px] w-32" />
          </div>

          <div className="mt-6 flex h-[90px] flex-col justify-center gap-3 max-[321px]:h-[72px] max-[321px]:gap-2">
            <Bar className="h-7 w-[85%] max-[321px]:h-5" />
            <Bar className="h-7 w-[60%] max-[321px]:h-5" />
          </div>

          <div className="mt-8 flex flex-col gap-6">
            <Box className="h-[181.5px] w-full" />
            <Box className="h-28 w-full" />
          </div>

          <Box className="mt-8 h-36.75 w-full" />

          <div className="mt-4 flex h-[19.5px] items-center">
            <Bar className="h-[7px] w-[75%]" />
          </div>

          <Bar className="mt-20 h-13.5 w-full rounded-[14px]" />
        </div>

        {/* ------------------------ Add Money · desktop ------------------------ */}
        <div className="hidden w-full max-w-[1208px] px-12 pt-9 pb-12 min-[900px]:block">
          <Box className="h-[52px] w-[155px] rounded-xl" />

          <div className="mt-[26px] flex h-10 items-center">
            <Bar className="h-8 w-[min(480px,70%)]" />
          </div>

          <div className={`mt-[26px] ${twoColGrid}`}>
            <Box className="h-[514px] w-full max-w-[648px]" />

            <div className={rightColCls}>
              <Box className="h-[244px] w-full" />
              <Box className="h-[110px] w-full" />
            </div>
          </div>
        </div>
      </>
    ) : (
      <>
        {/* -------------------- Home · mobile + tablet -------------------- */}
        <div className="mx-auto w-full max-w-[520px] p-6 max-[321px]:px-4 min-[900px]:hidden">
          <div className="flex h-[37.5px] items-center max-[321px]:h-[33px]">
            <Bar className="h-7 w-[70%]" />
          </div>

          <Box className="mt-4 h-46.25 w-full rounded-[22px]" />

          <div className="mt-6 grid grid-cols-4 gap-3">
            {Array.from({ length: 4 }, (_, i) => (
              <Box key={i} className="h-20 w-full" />
            ))}
          </div>

          <div className="mt-8 flex h-[28.5px] items-center justify-between">
            <Bar className="h-5 w-28" />
            <Bar className="h-[7px] w-8" />
          </div>

          {[0, 1].map((i) => (
            <div
              key={i}
              className={`flex h-[46.5px] w-full items-center justify-between ${
                i === 0 ? "mt-8" : "mt-12"
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="size-11 rounded-full bg-[#F0F0F0]" />
                <div className="flex flex-col gap-2">
                  <Bar className="h-3 w-20" />
                  <Bar className="h-[7px] w-16" />
                </div>
              </div>

              <div className="flex flex-col items-end gap-2">
                <Bar className="h-3 w-16" />
                <Bar className="h-[7px] w-12" />
              </div>
            </div>
          ))}

          <Box className="mt-12 h-[69px] w-full" />
        </div>

        {/* ---------------------------- Home · desktop ---------------------------- */}
        <div className="hidden w-full max-w-[1208px] px-12 pt-9 pb-12 min-[900px]:block">
          <div className="flex h-[16.5px] items-center">
            <Bar className="h-[7px] w-44" />
          </div>
          <div className="mt-[26px] flex h-10 items-center">
            <Bar className="h-8 w-[min(310px,60%)]" />
          </div>
          <div className="mt-[26px] flex h-5 items-center">
            <Bar className="h-[7px] w-[min(380px,60%)]" />
          </div>

          <div className="mt-6 grid gap-6 min-[1180px]:grid-cols-[minmax(0,1fr)_416px] min-[1180px]:items-start">
            <Box className="h-[219px] w-full rounded-[22px]" />
            <Box className="h-[203px] w-full" />
            <Box className="h-[281px] w-full" />
            <Box className="h-[262px] w-full" />
            <Box className="h-[142px] w-full min-[1180px]:col-span-2" />
          </div>
        </div>
      </>
    )}
  </div>
);

/* ------------------------------ Address field ------------------------------ */

// The wallet address box on the Send to screen (the card around it is drawn by
// the screen). The person types it or pastes it. It grows taller when the
// address wraps onto a second line, so the whole address can always be read.
// "Paste" fills it from the clipboard, and turns into "Clear" once it has text.
const AddressField = ({
  id,
  size,
  value,
  onChange,
  onBlur,
  onEnter,
  describedBy,
  invalid,
}: {
  id: string;
  size: "mobile" | "desktop";
  value: string;
  onChange: (value: string) => void;
  onBlur: () => void;
  onEnter: () => void;
  describedBy?: string;
  invalid: boolean;
}) => {
  const ref = useRef<HTMLTextAreaElement>(null);

  // Makes the box exactly as tall as its text. A box that is hidden (the other
  // screen size) reports a height of 0, so it is left alone until it shows.
  const fit = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    if (el.scrollHeight > 0) el.style.height = `${el.scrollHeight}px`;
  }, []);

  useLayoutEffect(() => {
    fit();
  }, [value, fit]);

  // Switching between the phone and desktop layouts changes the width
  useEffect(() => {
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [fit]);

  const paste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) onChange(text);
    } catch {
      // The browser blocked the clipboard: the person can still paste into
      // the box with Ctrl+V or by long-pressing it
      ref.current?.focus();
    }
  };

  const clear = () => {
    onChange("");
    ref.current?.focus();
  };

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <label
          htmlFor={id}
          className="text-[12px] font-normal text-[#756C7E] min-[900px]:text-[13px]"
        >
          Wallet address · {NETWORK}
        </label>

        <button
          type="button"
          onClick={value ? clear : paste}
          className="cursor-pointer text-[12px] font-semibold text-[#522A68] min-[900px]:text-[13px]"
        >
          {value ? "Clear" : "Paste"}
        </button>
      </div>

      <textarea
        ref={ref}
        id={id}
        rows={1}
        value={value}
        placeholder="Paste or type an address"
        autoComplete="off"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        onKeyDown={(e) => {
          // An address is one line: Enter carries on instead of adding a line
          if (e.key === "Enter") {
            e.preventDefault();
            onEnter();
          }
        }}
        className={`block w-full resize-none overflow-hidden bg-transparent break-all text-[#522A68] outline-none placeholder:font-normal placeholder:text-[#756C7E]/60 ${
          size === "mobile"
            ? "mt-2 text-[18px] leading-6 font-semibold placeholder:text-[14px]"
            : "mt-3 text-[24px] leading-8 font-bold placeholder:text-[16px]"
        }`}
      />
    </>
  );
};

const Home = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(!wireframeShown);
  // The desktop top bar (in AppLayout) shows the name of the current screen
  const layout = useOutletContext<LayoutContext | undefined>();
  const setTitle = layout?.setTitle;

  // Which screen is showing. Read from the browser's history state, so a
  // refresh on the Add Money, Top-up or Send screen stays on it.
  const [screen, setScreen] = useState<Screen>(() =>
    readScreen(window.history.state),
  );

  // The USDC balance (see walletUsdc above)
  const [usdcBalance, setUsdcBalance] = useState(walletUsdc);
  const assets = getAssets(usdcBalance);
  const balanceUsd = `$${fmtMoney(usdcBalance)}`;
  const balanceNgn = `≈ ₦${fmtNumber(usdcBalance * NGN_PER_USDC)}`;

  // The Add Money screen. The Kuda NGN balance the money is paid from (see
  // walletNgn above):
  const [ngnBalance, setNgnBalance] = useState(walletNgn);
  // The amount typed in the box, digits only ("150000"). It is also kept in the
  // browser's history, so a refresh on the Add Money screen keeps it.
  const [topUpDigits, setTopUpDigits] = useState<string>(() => {
    const saved = window.history.state?.topUpDigits;
    return typeof saved === "string" && /^\d{0,9}$/.test(saved)
      ? saved
      : START_TOPUP;
  });
  // true while "Processing…" shows after Confirm
  const [topUpBusy, setTopUpBusy] = useState(false);
  const topUpTimer = useRef<number | undefined>(undefined);
  // The top-up the Money added screen shows
  const [topUp, setTopUp] = useState<TopUp>(lastTopUp);

  // What the typed amount comes to
  const topUpNgn = topUpDigits === "" ? 0 : Number(topUpDigits);
  const topUpUsdc = usdcFor(topUpNgn);
  // A short reason the amount can't be used, or null if it is fine
  const topUpError =
    topUpNgn === 0
      ? null
      : topUpNgn < MIN_TOPUP_NGN
        ? `Minimum is ${ngnText(MIN_TOPUP_NGN)}`
        : topUpNgn > MAX_TOPUP_NGN
          ? `Maximum is ${ngnText(MAX_TOPUP_NGN)}`
          : topUpNgn > ngnBalance
            ? "More than your NGN balance"
            : null;
  const topUpReady = topUpNgn > 0 && !topUpError && !topUpBusy;
  const topUpLabel = topUpBusy
    ? "Processing…"
    : topUpNgn === 0
      ? "Enter an amount"
      : topUpError
        ? "Enter a valid amount"
        : `Confirm ${ngnText(topUpNgn)} top-up`;

  // The wallet address in the Send to box (typed, pasted, or filled in by
  // tapping a saved recipient). It is also kept in the browser's history, so a
  // refresh on the Send screens keeps it.
  const [sendAddress, setSendAddress] = useState<string>(() => {
    const saved = window.history.state?.sendAddress;
    return typeof saved === "string" ? saved : "";
  });
  // The red message only shows after the person has left the box
  const [addressTouched, setAddressTouched] = useState(false);

  // Works out who the transfer goes to. If the address is one of the saved
  // recipients (tapped, or typed in full), that recipient is selected.
  const addressValue = sendAddress.trim();
  const addressValid = ADDRESS_RE.test(addressValue);
  const savedMatch = SAVED_RECIPIENTS.find(
    (r) => r.address.toLowerCase() === addressValue.toLowerCase(),
  );
  const recipient: Recipient | null = addressValid
    ? (savedMatch ?? {
        id: "custom",
        name: shortAddress(addressValue),
        firstName: shortAddress(addressValue),
        address: addressValue,
        saved: false,
      })
    : null;
  // The later Send screens always show someone. Without a recipient (which
  // only happens if the page was opened on them directly) they show the first
  // saved one.
  const sendTo = recipient ?? SAVED_RECIPIENTS[0];
  const showAddressError =
    addressValue !== "" &&
    !addressValid &&
    (addressTouched || addressValue.length >= 42);
  const continueLabel = recipient
    ? `Continue with ${recipient.firstName}`
    : "Continue";

  // Moves forward to another screen of this page. The current URL is passed
  // so the route doesn't change, and the router's own state is kept.
  // homeSteps counts how many history entries sit between Home and here, so
  // "Back to wallet" always lands on Home, even after a refresh.
  const openScreen = (next: Screen) => {
    window.history.pushState(
      {
        ...(window.history.state ?? {}),
        homeScreen: next,
        homeSteps: (window.history.state?.homeSteps ?? 0) + 1,
      },
      "",
      window.location.href,
    );
    dissolve(() => {
      setScreen(next);
      window.scrollTo(0, 0);
    });
  };

  // The Add Money screen always opens with a fresh amount box
  const openAddMoney = () => {
    setTopUpDigits(START_TOPUP);
    setTopUpBusy(false);
    openScreen("addMoney");
  };

  // Typing in the amount box (or tapping a quick amount or Max). The amount is
  // written into the current history entry, so a refresh keeps it.
  const changeTopUp = (digits: string) => {
    setTopUpDigits(digits);
    try {
      window.history.replaceState(
        { ...(window.history.state ?? {}), topUpDigits: digits },
        "",
        window.location.href,
      );
    } catch {
      // history is blocked: the amount still works, it just won't survive a refresh
    }
  };

  // The Send button (mobile quick action and desktop "Move your money"). The
  // address box always starts empty.
  const openSend = () => {
    setSendAddress("");
    setAddressTouched(false);
    openScreen("send");
  };

  // The Receive button (mobile quick action and desktop "Move your money")
  const openReceive = () => openScreen("receive");

  // The Swap button (mobile quick action and desktop "Move your money")
  const openSwap = () => openScreen("swap");

  // The USD Coin row in "Your assets" (mobile and desktop): opens the USDC
  // screen. Same page, same route.
  const openUsdc = () => openScreen("usdc");

  // The rows of "Your assets" (mobile and desktop). The USD Coin row opens the
  // USDC screen, the Ethereum row opens the first screen of the Swap flow.
  // Figma: On click · Navigate to "20 · USD Coin" · Dissolve · Ease out · 200ms.
  // Both go through openScreen, which dissolves with DISSOLVE_MS (200ms) and
  // DISSOLVE_EASING (ease-out).
  const openAsset = (id: string) => {
    if (id === "usdc") openUsdc();
    else if (id === "eth") openSwap();
  };

  // The Confirm top-up button. It shows "Processing…" for a moment. Then
  // (Figma: "Set variable") the NGN balance goes down by what was paid, the
  // USDC balance goes up by what was bought, and the Money added screen opens.
  const confirmTopUp = () => {
    if (!topUpReady) return;
    const ngn = topUpNgn;
    const usdc = topUpUsdc;

    setTopUpBusy(true);
    topUpTimer.current = window.setTimeout(() => {
      walletNgn -= ngn;
      walletUsdc = Math.round((walletUsdc + usdc) * 100) / 100;
      lastTopUp = { ngn, usdc, ref: nextReference() };

      setNgnBalance(walletNgn);
      setUsdcBalance(walletUsdc);
      setTopUp(lastTopUp);
      setTopUpBusy(false);
      changeTopUp(""); // the box is empty if you come back to Add Money
      openScreen("topUp");
    }, TOPUP_PROCESS_MS);
  };

  // Stops a top-up that is still processing if the page is closed
  useEffect(() => () => window.clearTimeout(topUpTimer.current), []);

  // Back one step (browser history), or straight to Home if the page was
  // refreshed onto a screen
  const goBackOne = (to: Screen, ms?: number) => {
    if (readScreen(window.history.state) === screen) {
      pendingDissolveMs = ms; // the popstate listener below uses it
      window.history.back(); // ...and updates the screen
    } else {
      dissolve(() => setScreen(to), ms);
    }
  };
  const closeAddMoney = () => goBackOne("home");
  const closeSend = () => goBackOne("home");
  const closeReceive = () => goBackOne("home");
  const closeSwap = () => goBackOne("home");
  const closeUsdc = () => goBackOne("home");
  // The Back to wallet buttons on the Swap complete screen: Dissolve · Ease
  // out · 180ms
  const closeSwapToWallet = () => goBackOne("home", BACK_TO_WALLET_MS);
  const backToAddMoney = () => goBackOne("addMoney");
  const backToSend = () => goBackOne("send");
  const backToSendAmount = () => goBackOne("sendReview");

  // The address box: typing or pasting. Spaces and line breaks are removed (an
  // address has none). The address is also written into the current history
  // entry, so a refresh keeps it, and the next screens carry it along.
  const changeAddress = (value: string) => {
    const clean = value.replace(/\s/g, "");
    setSendAddress(clean);
    try {
      window.history.replaceState(
        { ...(window.history.state ?? {}), sendAddress: clean },
        "",
        window.location.href,
      );
    } catch {
      // history is blocked: the address still works, it just won't survive a refresh
    }
  };

  // Tapping a saved recipient fills the address box with their address.
  // Tapping the selected one again clears it.
  const selectSaved = (r: Recipient) => {
    setAddressTouched(false);
    changeAddress(savedMatch?.id === r.id ? "" : r.address);
  };

  // The Continue button (and Enter in the address box): on to the next screen
  // of the Send flow, only when the address is valid
  const continueSend = () => {
    if (!recipient) {
      setAddressTouched(true);
      return;
    }
    openScreen("sendReview");
  };

  // The Review transfer buttons: on to the Review transfer screen
  const openReview = () => openScreen("reviewTransfer");

  // From any screen of this page all the way back to Home
  const backToWallet = () => {
    const steps: number = window.history.state?.homeSteps ?? 0;
    if (readScreen(window.history.state) !== "home" && steps > 0) {
      window.history.go(-steps); // popstate updates the screen
    } else {
      dissolve(() => setScreen("home"));
    }
  };

  // Keeps the screen (and the address) in step with the browser's and the
  // phone's back button
  useEffect(() => {
    const onPopState = (e: PopStateEvent) => {
      const ms = pendingDissolveMs;
      pendingDissolveMs = undefined;
      // Leaving the page with the browser's back cancels a top-up that is
      // still processing
      window.clearTimeout(topUpTimer.current);
      setTopUpBusy(false);
      dissolve(() => {
        setScreen(readScreen(e.state));
        setTopUpDigits(
          typeof e.state?.topUpDigits === "string" ? e.state.topUpDigits : "",
        );
        setSendAddress(
          typeof e.state?.sendAddress === "string" ? e.state.sendAddress : "",
        );
        setAddressTouched(false);
      }, ms);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  // Tells the desktop top bar which screen this is
  useEffect(() => {
    setTitle?.(
      screen === "addMoney"
        ? "Add money"
        : screen === "topUp"
          ? "Money added"
          : screen === "send"
            ? "Send to"
            : screen === "sendReview"
              ? "Send amount"
              : screen === "reviewTransfer"
                ? "Review transfer"
                : screen === "receive"
                  ? "Receive crypto"
                  : screen === "swap"
                    ? "Swap"
                    : screen === "usdc"
                      ? "USD Coin"
                      : null,
    );
    return () => setTitle?.(null);
  }, [screen, setTitle]);

  // Hides the wireframe after a moment
  useEffect(() => {
    if (!loading) return;
    const timer = setTimeout(() => {
      wireframeShown = true;
      setLoading(false);
    }, WIREFRAME_MS);
    return () => clearTimeout(timer);
  }, [loading]);

  // The wireframe shows first (matching whichever screen is loading).
  // Review transfer is skipped here: it shows its own wireframe. Receive and
  // Swap have their own wireframes, which live in Receive.tsx and Swap.tsx.
  // The USDC screen has no wireframe yet (it isn't built), so it shows straight
  // away.
  if (loading && screen === "receive") {
    return <ReceiveWireframe />;
  }
  if (loading && screen === "swap") {
    return <SwapWireframe />;
  }
  if (
    loading &&
    screen !== "reviewTransfer" &&
    screen !== "swap" &&
    screen !== "usdc"
  ) {
    return <HomeWireframe screen={screen} />;
  }

  /* ---------------------------- USDC (own component) --------------------------- */
  // Lives in Usdc.tsx, but is still shown from this page and route. Home
  // passes it what it needs as props.
  if (screen === "usdc") {
    return (
      <Usdc
        onBack={closeUsdc}
        balance={usdcBalance}
        onBuy={openAddMoney}
        onSend={openSend}
      />
    );
  }

  /* --------------------------- Swap (own component) --------------------------- */
  // Lives in Swap.tsx, but is still shown from this page and route.
  if (screen === "swap") {
    return (
      <Swap
        onBack={closeSwap}
        onBackToWallet={closeSwapToWallet}
        available={usdcBalance}
      />
    );
  }

  /* ------------------------- Receive (own component) ------------------------- */
  // Lives in Receive.tsx, but is still shown from this page and route.
  if (screen === "receive") {
    return <Receive onBack={closeReceive} />;
  }

  /* ---------------------- Review transfer (own component) ---------------------- */
  // Lives in ReviewTransfer.tsx, but is still shown from this page and route.
  // It shows the recipient that was chosen on the Send to screen.
  if (screen === "reviewTransfer") {
    return (
      <ReviewTransfer
        recipientName={sendTo.name}
        network={NETWORK}
        address={sendTo.address}
        amount="50.00"
        fee="0.02 USDC"
        onBack={backToSendAmount}
        onBackToWallet={backToWallet}
      />
    );
  }

  /* ------------------------------ Send amount screen ------------------------- */
  // The screen "Continue" opens (screen name: "sendReview").
  if (screen === "sendReview") {
    return (
      <>
        {/* ------------------------ Mobile + tablet (below 900px) ------------------------ */}
        <div className="mx-auto w-full max-w-[520px] p-6 max-[321px]:px-4 min-[900px]:hidden">
          <div className="flex items-center gap-3">
            {/* Back arrow: returns to the Send to screen */}
            <button
              type="button"
              onClick={backToSend}
              aria-label="Back"
              className="cursor-pointer"
            >
              <img src={back} alt="" />
            </button>

            <h2 className="text-[17px] font-semibold text-[#21162D]">
              Send amount
            </h2>
          </div>

          {/* Who it goes to */}
          <div className="mt-[31px] w-full rounded-2xl bg-[#F6F3F8] px-4 pt-[13px] pb-4">
            <p className="text-[10px] leading-3 font-semibold text-[#756C7E]">
              TO
            </p>
            <p className="mt-[9px] text-[15px] leading-[22px] font-semibold break-all text-[#522A68]">
              {sendTo.name} · {NETWORK}
            </p>
          </div>

          {/* The amount */}
          <div className="flex flex-col items-center text-center">
            <p className="mt-[45px] text-[14px] leading-5 font-normal text-[#756C7E]">
              You send
            </p>

            <p className="mt-[32px] text-[52px] leading-none font-bold text-[#21162D] max-[321px]:text-[44px]">
              50.00
            </p>

            <p className="mt-[21px] flex items-center gap-[7px] text-[14px] leading-5 font-normal text-[#756C7E]">
              <span>USDC</span>
              <span aria-hidden="true">≈</span>
              <span>$50.00</span>
            </p>
          </div>

          <p className="mt-[47px] text-[13px] leading-[19.5px] font-normal text-[#756C7E]">
            Available: {usdcBalance} USDC
          </p>

          <p className="mt-[26px] text-[13px] leading-[19.5px] font-normal text-[#522A68]">
            Demo transfer amount · 50 USDC
          </p>
          <p className="mt-[9px] text-[12px] leading-[18px] font-normal text-[#522A68]">
            Amounts are prefilled for this prototype.
          </p>

          {/* The note */}
          <div className="mt-[34px] w-full rounded-2xl bg-[#F6F3F8] px-4 pt-4 pb-[34px]">
            <p className="text-[12px] leading-[14px] font-normal text-[#756C7E]">
              Add a note (optional)
            </p>
            <p className="mt-4 text-[16px] leading-6 font-normal text-[#21162D]">
              For the weekend ✨
            </p>
          </div>

          <p className="mt-[42px] text-[13px] leading-[19.5px] font-normal text-[#756C7E]">
            Network fee estimate: 0.02 USDC
          </p>

          <button
            type="button"
            onClick={openReview}
            className="mt-[36px] h-13.5 w-full cursor-pointer rounded-[14px] bg-[#522A68] text-[15px] font-semibold text-white"
          >
            Review transfer
          </button>
        </div>

        {/* ------------------------------ Desktop (900px and up) ------------------------------ */}
        <div className="hidden w-full max-w-[1208px] px-12 pt-9 pb-12 min-[900px]:block">
          <button
            type="button"
            onClick={backToSend}
            className="flex h-[52px] cursor-pointer items-center gap-2 rounded-xl bg-[#F6F3F8] px-5 text-[14px] font-semibold text-[#522A68]"
          >
            <GoArrowLeft aria-hidden="true" />
            Back
          </button>

          <h1 className="mt-[26px] text-[30px] leading-10 font-bold text-[#21162D]">
            Send amount
          </h1>

          {/* Same layout as the Swap screen: the left card is always 648px
              wide, the right column sits beside it from 1400px. */}
          <div className={`mt-[26px] ${twoColGrid}`}>
            {/* The amount */}
            <section className={leftCardCls}>
              <div className="rounded-2xl bg-[#F6F3F8] p-7 pb-[26px]">
                <p className="text-[11px] leading-4 text-[#756C7E]">TO</p>
                <p className="mt-1 text-[15px] leading-6 font-semibold break-all text-[#522A68]">
                  {sendTo.name} · {NETWORK}
                </p>
              </div>

              <p className="mt-8 text-[13px] leading-[18px] text-[#756C7E]">
                You send
              </p>

              <p className="mt-[23px] text-[54px] leading-none font-bold text-[#21162D]">
                50.00
              </p>

              <p className="mt-[23px] flex items-center gap-2 text-[14px] leading-5 text-[#756C7E]">
                <span>USDC</span>
                <span aria-hidden="true">≈</span>
                <span>$50.00</span>
              </p>

              <p className="mt-[30px] text-[13px] leading-[18px] text-[#756C7E]">
                Available: {usdcBalance} USDC
              </p>

              <div className="mt-[21px] rounded-2xl bg-[#F6F3F8] p-7 pt-[29px] pb-[25px]">
                <p className="text-[12px] leading-4 text-[#756C7E]">
                  Add a note (optional)
                </p>
                <p className="mt-[7px] text-[15px] leading-6 text-[#21162D]">
                  For the weekend ✨
                </p>
              </div>

              <button
                type="button"
                onClick={openReview}
                className="mt-5 flex h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#522A68] text-[14px] font-semibold text-white"
              >
                Review transfer
                <GoArrowRight aria-hidden="true" />
              </button>
            </section>

            {/* The summary and the prototype note */}
            <div className={rightColCls}>
              <section className={`${cardCls} pt-[30px] pb-[29px]`}>
                <h2 className="text-[18px] leading-6 font-semibold text-[#21162D]">
                  Transfer summary
                </h2>

                <div className="mt-5 flex flex-col gap-[21px]">
                  {getSendSummary(sendTo.name).map((row) => (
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

              <section className="rounded-2xl bg-[#F6F3F8] p-7 pb-[27px]">
                <h2 className="text-[15px] leading-[22px] font-semibold text-[#522A68]">
                  Demo transfer amount · 50 USDC
                </h2>
                <p className="mt-2 text-[14px] leading-5 text-[#756C7E]">
                  Amounts are prefilled for this prototype.
                </p>
              </section>
            </div>
          </div>
        </div>
      </>
    );
  }

  /* ------------------------------ Send to screen ----------------------------- */
  if (screen === "send") {
    return (
      <>
        {/* ------------------------ Mobile + tablet (below 900px) ------------------------ */}
        <div className="mx-auto w-full max-w-[520px] p-6 max-[321px]:px-4 min-[900px]:hidden">
          <div className="flex items-center gap-3">
            {/* Back arrow: returns to Home */}
            <button
              type="button"
              onClick={closeSend}
              aria-label="Back"
              className="cursor-pointer"
            >
              <img src={back} alt="" />
            </button>

            <h2 className="text-[17px] font-semibold text-[#21162D]">
              Send to
            </h2>
          </div>

          <h1 className="mt-10 text-[27px] font-bold text-[#21162D] max-[321px]:text-[22px]">
            Who are you sending to?
          </h1>

          <p className="mt-[13px] text-[13px] font-normal text-[#756C7E]">
            Use a wallet address or a saved recipient.
          </p>

          {/* Wallet address: type it or paste it */}
          <div
            className={`mt-[41px] flex min-h-21 flex-col rounded-2xl bg-[#F6F3F8] px-4 py-3 ${
              showAddressError
                ? "ring-2 ring-[#E5484D]"
                : "focus-within:ring-2 focus-within:ring-[#522A68]/30"
            }`}
          >
            <AddressField
              id="send-address-mobile"
              size="mobile"
              value={sendAddress}
              onChange={changeAddress}
              onBlur={() => setAddressTouched(true)}
              onEnter={continueSend}
              invalid={showAddressError}
              describedBy={
                showAddressError ? "send-address-mobile-error" : undefined
              }
            />
          </div>

          {showAddressError && (
            <p
              id="send-address-mobile-error"
              role="alert"
              className="mt-2 text-[12px] leading-4 font-medium text-[#E5484D]"
            >
              {ADDRESS_ERROR}
            </p>
          )}

          <h4 className="mt-11 text-[11px] font-semibold text-[#756C7E] uppercase">
            Saved recipients
          </h4>

          {/* Saved recipients: tap one to fill in their address. The selected
              one has a purple border. */}
          <div className="mt-5.5 flex flex-col gap-3">
            {SAVED_RECIPIENTS.map((r) => {
              const selected = savedMatch?.id === r.id;

              return (
                <button
                  key={r.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => selectSaved(r)}
                  className={`block min-h-22 w-full cursor-pointer rounded-2xl bg-[#F6F3F8] px-4 pt-4 pb-5 text-left outline-none focus-visible:ring-2 focus-visible:ring-[#522A68]/40 ${
                    selected ? "ring-2 ring-[#522A68]" : ""
                  }`}
                >
                  <span className="flex items-center gap-6">
                    <RxArrowTopRight
                      aria-hidden="true"
                      className="relative -top-[3px] size-6 shrink-0 text-[#522A68]"
                    />

                    <span className="min-w-0">
                      <span className="block truncate text-[16px] font-semibold text-[#21162D]">
                        {r.name}
                      </span>
                      <span className="mt-1.5 block truncate text-[12px] font-normal text-[#756C7E]">
                        {shortAddress(r.address)} · {NETWORK}
                      </span>
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          {/* Note. The line breaks match the design; on very small phones they
              are dropped so the text simply wraps. */}
          <div className="mt-[59px] rounded-2xl bg-[#F6F3F8] px-4 pt-4 pb-[21px]">
            <h4 className="text-[14px] font-semibold text-[#522A68]">
              Same network. Safer transfer.
            </h4>
            <p className="mt-[9px] text-[12px] leading-[17px] font-normal text-[#756C7E]">
              Only send to an address that supports USDC{" "}
              <br className="max-[340px]:hidden" />
              on Base. Transfers can’t be reversed.{" "}
              <br className="max-[340px]:hidden" />
              Verify the full address before confirming.
            </p>
          </div>

          {/* Faded and unclickable until the address is a valid one. The label
              follows the choice: "Continue with Tobi" for a saved recipient,
              the short address for a new one. */}
          <button
            type="button"
            onClick={continueSend}
            disabled={!recipient}
            className="mt-[82px] h-13.5 w-full rounded-[14px] bg-[#522A68] px-4 text-[15px] font-semibold text-white enabled:cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
          >
            <span className="block truncate">{continueLabel}</span>
          </button>
        </div>

        {/* ------------------------------ Desktop (900px and up) ------------------------------ */}
        <div className="hidden w-full max-w-[1208px] px-12 pt-9 pb-12 min-[900px]:block">
          <button
            type="button"
            onClick={closeSend}
            className="flex h-[52px] cursor-pointer items-center gap-2 rounded-xl bg-[#F6F3F8] px-5 text-[14px] font-semibold text-[#522A68]"
          >
            <GoArrowLeft aria-hidden="true" />
            Back to wallet
          </button>

          <h1 className="mt-[26px] text-[32px] leading-10 font-bold text-[#21162D]">
            Who are you sending to?
          </h1>

          {/* Same layout as the Swap screen: the left card is always 648px
              wide, the right column sits beside it from 1400px. */}
          <div className={`mt-[26px] ${twoColGrid}`}>
            {/* Recipient */}
            <section className={leftCardCls}>
              <p className="text-[14px] leading-5 text-[#756C7E]">
                Use a wallet address or a saved recipient.
              </p>

              {/* Wallet address: type it or paste it */}
              <div
                className={`mt-5 flex min-h-32 flex-col rounded-2xl bg-[#F6F3F8] p-7 ${
                  showAddressError
                    ? "ring-2 ring-[#E5484D]"
                    : "focus-within:ring-2 focus-within:ring-[#522A68]/30"
                }`}
              >
                <AddressField
                  id="send-address-desktop"
                  size="desktop"
                  value={sendAddress}
                  onChange={changeAddress}
                  onBlur={() => setAddressTouched(true)}
                  onEnter={continueSend}
                  invalid={showAddressError}
                  describedBy={
                    showAddressError ? "send-address-desktop-error" : undefined
                  }
                />
              </div>

              {showAddressError && (
                <p
                  id="send-address-desktop-error"
                  role="alert"
                  className="mt-2 text-[12px] leading-4 font-medium text-[#E5484D]"
                >
                  {ADDRESS_ERROR}
                </p>
              )}

              <h2 className="mt-5 text-[11px] font-semibold text-[#756C7E] uppercase">
                Saved recipients
              </h2>

              {/* Saved recipients: click one to fill in their address. The
                  selected one has a purple border. */}
              <div className="mt-5 flex flex-col gap-3">
                {SAVED_RECIPIENTS.map((r) => {
                  const selected = savedMatch?.id === r.id;

                  return (
                    <button
                      key={r.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => selectSaved(r)}
                      className={`block w-full cursor-pointer rounded-2xl bg-[#F6F3F8] p-7 text-left outline-none focus-visible:ring-2 focus-visible:ring-[#522A68]/40 ${
                        selected ? "ring-2 ring-[#522A68]" : ""
                      }`}
                    >
                      <span className="flex items-center gap-2.5 text-[18px] font-semibold text-[#522A68]">
                        <GoArrowUpRight
                          aria-hidden="true"
                          className="size-4 shrink-0"
                        />
                        {r.name}
                      </span>
                      <span className="mt-1 block text-[13px] text-[#756C7E]">
                        {shortAddress(r.address)} · {NETWORK}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Faded and unclickable until the address is a valid one. The
                  label follows the choice. */}
              <button
                type="button"
                onClick={continueSend}
                disabled={!recipient}
                className="mt-5 flex h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#522A68] px-4 text-[14px] font-semibold text-white enabled:cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
              >
                <span className="truncate">{continueLabel}</span>
                <GoArrowRight aria-hidden="true" className="shrink-0" />
              </button>
            </section>

            {/* The note and the steps */}
            <div className={rightColCls}>
              <section className="rounded-2xl bg-[#F6F3F8] p-7">
                <h2 className="text-[15px] leading-[22px] font-semibold text-[#522A68]">
                  Same network. Safer transfer.
                </h2>

                <p className="mt-2 text-[13px] text-[#756C7E]">
                  Only send to an address that supports USDC on Base. Transfers
                  can’t be reversed.
                </p>

                <p className="mt-[18px] text-[13px] text-[#756C7E]">
                  Verify the full address before confirming.
                </p>
              </section>

              <section className={cardCls}>
                <p className="text-[11px] font-bold tracking-wide text-[#522A68] uppercase">
                  YOUR TRANSFER
                </p>

                <ol className="mt-[18px] flex flex-col gap-[18px]">
                  {SEND_STEPS.map((label, i) => (
                    <li
                      key={label}
                      aria-current={i === 0 ? "step" : undefined}
                      className={`flex items-center gap-2.5 text-[15px] leading-[22px] ${
                        i === 0
                          ? "font-medium text-[#522A68]"
                          : "text-[#756C7E]"
                      }`}
                    >
                      <span>{i + 1}</span>
                      <span>{label}</span>
                    </li>
                  ))}
                </ol>
              </section>
            </div>
          </div>
        </div>
      </>
    );
  }

  /* --------------------------- Money added screen --------------------------- */
  if (screen === "topUp") {
    return (
      <>
        {/* ------------------------ Mobile + tablet (below 900px) ------------------------ */}
        <div className="mx-auto w-full max-w-[520px] p-6 max-[321px]:px-4 min-[900px]:hidden">
          <div className="flex items-center gap-3">
            {/* Back arrow: goes back to the Add Money screen */}
            <button
              type="button"
              onClick={backToAddMoney}
              aria-label="Back"
              className="cursor-pointer"
            >
              <img src={back} alt="" />
            </button>

            <h2 className="text-[17px] font-semibold text-[#21162D]">
              Money added
            </h2>
          </div>

          <div className="mt-18 flex flex-col items-center text-center">
            <img src={check} alt="" className="mx-auto size-24" />

            <h1 className="mt-5 text-[28px] font-bold text-[#21162D] max-[321px]:text-[24px]">
              Your dollars are here
            </h1>

            <p className="mt-3 text-[34px] font-bold break-words text-[#522A68] max-[321px]:text-[28px]">
              +{fmtMoney(topUp.usdc)} USDC
            </p>

            <p className="mt-2 text-[14px] font-normal text-[#756C7E]">
              Added to your wallet on Base
            </p>
          </div>

          <div className="mt-10 w-full rounded-2xl bg-[#F6F3F8] p-6">
            <div className="flex flex-col gap-3">
              {getTopUpDetails(topUp).map((row) => (
                <div key={row.label} className="flex justify-between gap-4">
                  <p className="text-[13px] font-normal text-[#756C7E]">
                    {row.label}
                  </p>
                  <p className="text-right text-[13px] font-medium text-[#21162D]">
                    {row.value}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <p className="mt-12 text-[13px] font-normal text-[#756C7E]">
            A receipt is saved in your activity
          </p>

          <button
            type="button"
            onClick={backToWallet}
            className="mt-20 h-13.5 w-full cursor-pointer rounded-[14px] bg-[#522A68] text-[15px] font-semibold text-white"
          >
            Back to wallet
          </button>
        </div>

        {/* ------------------------------ Desktop (900px and up) ------------------------------ */}
        <div className="hidden w-full max-w-[1208px] px-12 pt-9 pb-12 min-[900px]:block">
          <button
            type="button"
            onClick={backToWallet}
            className="flex h-[52px] cursor-pointer items-center gap-2 rounded-xl bg-[#F6F3F8] px-5 text-[14px] font-semibold text-[#522A68]"
          >
            <GoArrowLeft aria-hidden="true" />
            Wallet
          </button>

          <h1 className="mt-[26px] text-[32px] leading-10 font-bold text-[#21162D]">
            Your dollars are here.
          </h1>

          {/* Same layout as the Swap screen: the left card is always 648px
              wide, the right column sits beside it from 1400px. */}
          <div className={`mt-[26px] ${twoColGrid}`}>
            {/* The result */}
            <section className={leftCardCls}>
              <img src={check} alt="" className="size-[72px]" />

              <h2 className="mt-[22px] text-[32px] leading-10 font-bold text-[#21162D]">
                Your dollars are here
              </h2>

              <p className="mt-[31px] text-[40px] leading-none font-bold break-words text-[#522A68]">
                +{fmtMoney(topUp.usdc)} USDC
              </p>

              <p className="mt-[29px] text-[14px] leading-5 text-[#756C7E]">
                Added to your wallet on Base
              </p>

              <button
                type="button"
                onClick={backToWallet}
                className="mt-5 flex h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#522A68] text-[14px] font-semibold text-white"
              >
                Back to wallet
                <GoArrowRight aria-hidden="true" />
              </button>
            </section>

            {/* The details, the receipt note and View activity */}
            <div className={rightColCls}>
              <section className={cardCls}>
                <h2 className="text-[18px] leading-7 font-semibold text-[#21162D]">
                  Top-up details
                </h2>

                <div className="mt-[18px] flex flex-col gap-[21px]">
                  {getTopUpDetails(topUp).map((row) => (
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
                  All in one place
                </h2>
                <p className="mt-[7px] text-[14px] leading-5 text-[#756C7E]">
                  A receipt is saved in your activity.
                </p>
              </section>

              <button
                type="button"
                // TODO: point this at your activity page
                onClick={() => navigate("/activity")}
                className="flex h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#F6F3F8] text-[14px] font-semibold text-[#522A68]"
              >
                View activity
                <GoArrowRight aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </>
    );
  }

  /* ---------------------------- Add Money screen ---------------------------- */
  if (screen === "addMoney") {
    // The box gets a purple ring while you type in it, and a red one when the
    // amount can't be used
    const payRing = topUpError
      ? "ring-2 ring-[#E5484D]"
      : "focus-within:ring-2 focus-within:ring-[#522A68]/30";

    // What "You receive" shows. Empty until an amount is typed.
    const receiveText = `${topUpNgn > 0 ? fmtMoney(topUpUsdc) : "0.00"} USDC`;
    const receiveDim = topUpNgn > 0 ? "" : "opacity-50";

    // The most the Max button can fill in
    const maxTopUp = Math.min(ngnBalance, MAX_TOPUP_NGN);

    // The quick amounts. They are shared by the mobile and desktop layouts.
    const quickAmounts = TOPUP_QUICK.map((amount) => {
      const selected = topUpNgn === amount;

      return (
        <button
          key={amount}
          type="button"
          aria-pressed={selected}
          disabled={topUpBusy}
          onClick={() => changeTopUp(String(amount))}
          className={`h-8 cursor-pointer rounded-full px-3 text-[12px] font-medium disabled:cursor-not-allowed disabled:opacity-60 ${
            selected
              ? "bg-[#522A68] text-white"
              : "bg-white text-[#522A68] hover:bg-[#EFEAF3]"
          }`}
        >
          {ngnText(amount)}
        </button>
      );
    });

    // The line under the box: your NGN balance (or what is wrong with the
    // amount) and the Max button. Its row is only as tall as the text, so the
    // button doesn't change the size of the card.
    const balanceRow = (errorId: string) => (
      <div className="flex h-4 items-center justify-between gap-3 text-[12px] leading-4 text-[#756C7E]">
        {topUpError ? (
          <p id={errorId} role="alert" className="font-medium text-[#E5484D]">
            {topUpError}
          </p>
        ) : (
          <p>Kuda NGN balance: {ngnText(ngnBalance)}</p>
        )}

        <button
          type="button"
          onClick={() => changeTopUp(String(maxTopUp))}
          disabled={topUpBusy || maxTopUp <= 0}
          className="h-6 shrink-0 cursor-pointer rounded-md bg-white px-2.5 text-[12px] leading-none font-semibold text-[#522A68] hover:bg-[#EFEAF3] disabled:cursor-not-allowed disabled:opacity-50"
        >
          Max
        </button>
      </div>
    );

    return (
      <>
        {/* ------------------------ Mobile + tablet (below 900px) ------------------------ */}
        <div className="mx-auto w-full max-w-[520px] p-6 max-[321px]:px-4 min-[900px]:hidden">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={closeAddMoney}
              aria-label="Back"
              className="cursor-pointer"
            >
              <img src={back} alt="" />
            </button>

            <h1 className="text-[17px] font-semibold text-[#21162D]">
              Add Money
            </h1>
          </div>

          <h4 className="mt-12 text-[13px] font-normal text-[#756C7E]">
            TOP UP WITH NGN
          </h4>

          <h2 className="mt-6 text-[30px] font-bold text-[#21162D] max-[321px]:text-[24px]">
            A local start. A global balance.
          </h2>

          <div className="mt-8 flex flex-col gap-6">
            {/* You pay: type the amount */}
            <div
              className={`min-h-28 w-full rounded-2xl bg-[#F6F3F8] px-6 py-5 ${payRing}`}
            >
              <label
                htmlFor="topup-amount-mobile"
                className="block text-[13px] font-normal text-[#756C7E]"
              >
                You pay
              </label>

              <div className="mt-1.5 flex items-center text-[32px] font-semibold text-[#21162D] max-[321px]:text-[26px]">
                <span
                  aria-hidden="true"
                  className={topUpNgn > 0 ? "" : "text-[#B8AFC2]"}
                >
                  ₦
                </span>
                <NairaInput
                  id="topup-amount-mobile"
                  digits={topUpDigits}
                  onChange={changeTopUp}
                  readOnly={topUpBusy}
                  invalid={!!topUpError}
                  describedBy={topUpError ? "topup-error-mobile" : undefined}
                  className="h-12 text-[32px] font-semibold text-[#21162D] max-[321px]:text-[26px]"
                />
              </div>

              <div className="mt-1">{balanceRow("topup-error-mobile")}</div>

              <div className="mt-4 grid grid-cols-3 gap-2">{quickAmounts}</div>
            </div>

            <div className="min-h-28 w-full rounded-2xl bg-[#F6F3F8] px-6 py-5">
              <h4 className="text-[13px] font-normal text-[#756C7E]">
                You receive · Base network
              </h4>

              <p
                aria-live="polite"
                className={`mt-1.5 text-[32px] font-semibold break-words text-[#21162D] max-[321px]:text-[26px] ${receiveDim}`}
              >
                {receiveText}
              </p>
            </div>
          </div>

          <div className="mt-8 w-full rounded-2xl bg-[#F6F3F8] p-6">
            <div className="flex flex-col gap-2">
              {QUOTE.map((row) => (
                <div key={row.label} className="flex justify-between gap-4">
                  <p className="text-[13px] font-normal text-[#756C7E]">
                    {row.label}
                  </p>
                  <p className="text-right text-[13px] font-medium text-[#21162D]">
                    {row.value}
                  </p>
                </div>
              ))}

              <p className="text-[11px] font-normal text-[#756C7E]">
                Illustrative quote · Not a live exchange rate
              </p>
            </div>
          </div>

          <p className="mt-4 text-[13px] font-normal text-[#756C7E]">
            Make sure your Kuda NGN balance is funded.
          </p>

          <button
            type="button"
            onClick={confirmTopUp}
            disabled={!topUpReady}
            aria-busy={topUpBusy}
            className={`mt-20 h-13.5 w-full cursor-pointer rounded-[14px] bg-[#522A68] text-[15px] font-semibold text-white ${disabledBtnCls} ${
              topUpBusy ? "disabled:cursor-wait" : ""
            }`}
          >
            {topUpLabel}
          </button>
        </div>

        {/* ------------------------------ Desktop (900px and up) ------------------------------ */}
        <div className="hidden w-full max-w-[1208px] px-12 pt-9 pb-12 min-[900px]:block">
          <button
            type="button"
            onClick={closeAddMoney}
            className="flex h-[52px] cursor-pointer items-center gap-2 rounded-xl bg-[#F6F3F8] px-5 text-[14px] font-semibold text-[#522A68]"
          >
            <GoArrowLeft aria-hidden="true" />
            Back to wallet
          </button>

          <h1 className="mt-[26px] text-[32px] leading-10 font-bold text-[#21162D]">
            A local start. A global balance.
          </h1>

          {/* Same layout as the Swap screen: the left card is always 648px
              wide, the right column sits beside it from 1400px. */}
          <div className={`mt-[26px] ${twoColGrid}`}>
            {/* The amounts */}
            <section className={leftCardCls}>
              <p className="text-[11px] font-bold tracking-wide text-[#522A68] uppercase">
                TOP UP WITH NGN
              </p>

              {/* You pay: type the amount */}
              <div
                className={`mt-5 flex flex-col rounded-2xl bg-[#F6F3F8] p-7 ${payRing}`}
              >
                <label
                  htmlFor="topup-amount-desktop"
                  className="block text-[13px] text-[#756C7E]"
                >
                  You pay
                </label>

                <div className="mt-3 flex items-center text-[36px] leading-none font-bold text-[#522A68]">
                  <span
                    aria-hidden="true"
                    className={topUpNgn > 0 ? "" : "text-[#B8AFC2]"}
                  >
                    ₦
                  </span>
                  <NairaInput
                    id="topup-amount-desktop"
                    digits={topUpDigits}
                    onChange={changeTopUp}
                    readOnly={topUpBusy}
                    invalid={!!topUpError}
                    describedBy={topUpError ? "topup-error-desktop" : undefined}
                    className="h-9 text-[36px] leading-none font-bold text-[#522A68]"
                  />
                </div>

                <div className="mt-3">{balanceRow("topup-error-desktop")}</div>

                <div className="mt-4 flex flex-wrap gap-2">{quickAmounts}</div>
              </div>

              <div className="mt-5 flex h-32 flex-col rounded-2xl bg-[#F6F3F8] p-7">
                <p className="text-[13px] text-[#756C7E]">
                  You receive · Base network
                </p>
                <p
                  aria-live="polite"
                  className={`mt-3 truncate text-[36px] leading-none font-bold text-[#522A68] ${receiveDim}`}
                >
                  {receiveText}
                </p>
              </div>

              <button
                type="button"
                onClick={confirmTopUp}
                disabled={!topUpReady}
                aria-busy={topUpBusy}
                className={`mt-5 flex h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#522A68] text-[14px] font-semibold text-white ${disabledBtnCls} ${
                  topUpBusy ? "disabled:cursor-wait" : ""
                }`}
              >
                {topUpLabel}
                {topUpReady && <GoArrowRight aria-hidden="true" />}
              </button>
            </section>

            {/* The quote and the reminder */}
            <div className={rightColCls}>
              <section className={cardCls}>
                <h2 className="text-[18px] leading-6 font-semibold text-[#21162D]">
                  Your top-up at a glance
                </h2>

                <div className="mt-6 flex flex-col gap-[21px]">
                  {QUOTE.map((row) => (
                    <div key={row.label} className="flex justify-between gap-4">
                      <p className="text-[13px] text-[#756C7E]">{row.label}</p>
                      <p className="text-right text-[13px] font-medium text-[#21162D]">
                        {row.value}
                      </p>
                    </div>
                  ))}

                  <p className="text-[11px] text-[#756C7E]">
                    Illustrative quote · Not a live exchange rate
                  </p>
                </div>
              </section>

              <section className="rounded-2xl bg-[#F6F3F8] p-7">
                <h2 className="text-[15px] font-semibold text-[#522A68]">
                  Before you add money
                </h2>
                <p className="mt-2.5 text-[14px] text-[#756C7E]">
                  Make sure your Kuda NGN balance is funded.
                </p>
              </section>
            </div>
          </div>
        </div>
      </>
    );
  }

  /* ------------------------------- Home screen ------------------------------ */
  return (
    <>
      {/* ------------------------ Mobile + tablet (below 900px) ------------------------ */}
      <div className="mx-auto w-full max-w-[520px] p-6 max-[321px]:px-4 min-[900px]:hidden">
        <h1 className="text-[25px] font-bold text-[#522A68] max-[321px]:text-[22px]">
          Good morning, Amara
        </h1>

        <div className="mt-4 min-h-46.25 w-full rounded-[22px] bg-[#522A68] p-4 text-white">
          <h2 className="text-[11px] font-medium">TOTAL BALANCE · USD</h2>

          <p className="mt-4 text-[38px] font-bold text-white max-[321px]:text-[30px]">
            {balanceUsd}
          </p>

          <p className="mt-1.5 text-[13px] font-normal">{balanceNgn}</p>

          <p className="mt-3 text-[11px] font-normal">
            Demo wallet · Explore with sample funds
          </p>
        </div>

        {/* The four quick actions share the width, so they fit any phone */}
        <div className="mt-6 grid grid-cols-4 gap-3">
          {/* A button, so it can be tapped and reached with the keyboard.
              It opens the Add Money screen. */}
          <button
            type="button"
            onClick={openAddMoney}
            className="flex h-20 w-full cursor-pointer flex-col items-center gap-4 rounded-2xl bg-[#F6F3F8] py-4 text-center"
          >
            <HiPlusSm />
            <span className="text-[11px] font-semibold text-[#522A68]">
              Add Money
            </span>
          </button>

          {/* Send: opens the Send screen */}
          <button
            type="button"
            onClick={openSend}
            className="flex h-20 w-full cursor-pointer flex-col items-center gap-4 rounded-2xl bg-[#F6F3F8] py-4 text-center"
          >
            <GoArrowUpRight />
            <span className="text-[11px] font-semibold text-[#522A68]">
              Send
            </span>
          </button>

          {/* Receive: opens the Receive screen */}
          <button
            type="button"
            onClick={openReceive}
            className="flex h-20 w-full cursor-pointer flex-col items-center gap-4 rounded-2xl bg-[#F6F3F8] py-4 text-center"
          >
            <HiMiniArrowDownLeft />
            <span className="text-[11px] font-semibold text-[#522A68]">
              Receive
            </span>
          </button>

          {/* Swap: opens the Swap screen */}
          <button
            type="button"
            onClick={openSwap}
            className="flex h-20 w-full cursor-pointer flex-col items-center gap-4 rounded-2xl bg-[#F6F3F8] py-4 text-center"
          >
            <img src={swap} alt="" className="size-4" />
            <span className="text-[11px] font-semibold text-[#522A68]">
              Swap
            </span>
          </button>
        </div>

        <div className="mt-8 flex justify-between">
          <h2 className="text-[19px] font-semibold text-[#21162D]">
            Your assets
          </h2>

          <p className="text-[12px] font-medium text-[#756C7E]">USD</p>
        </div>

        {/* Each row is a button: USD Coin opens the USDC screen, Ethereum
            opens the first Swap screen. Both look exactly the same. */}
        {assets.map((asset, i) => {
          const rowCls = `flex w-full justify-between gap-3 ${
            i === 0 ? "mt-8" : "mt-12"
          }`;

          const content = (
            <>
              <span className="flex min-w-0 gap-3">
                <img src={asset.icon} alt="" className="shrink-0" />

                <span className="flex flex-col gap-1.5">
                  <span className="block text-[15px] font-semibold text-[#21162D]">
                    {asset.name}
                  </span>
                  <span className="block text-[12px] font-normal whitespace-nowrap text-[#756C7E]">
                    {asset.network}
                  </span>
                </span>
              </span>

              <span className="flex shrink-0 flex-col gap-1.5">
                <span className="block text-[14px] font-semibold text-[#21162D]">
                  {asset.amount}
                </span>

                <span className="block text-[12px] font-normal text-[#756C7E]">
                  {asset.value}
                </span>
              </span>
            </>
          );

          return (
            <button
              key={asset.id}
              type="button"
              onClick={() => openAsset(asset.id)}
              className={`${rowCls} cursor-pointer rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-[#522A68]/40`}
            >
              {content}
            </button>
          );
        })}

        <div className="mt-12 w-full rounded-2xl bg-[#F6F3F8] px-4 py-3">
          <h5 className="text-[14px] font-semibold text-[#522A68]">
            New to digital dollars?
          </h5>

          <div className="mt-1.5 flex items-center gap-1 text-[#756C7E]">
            <p className="text-[12px] font-normal">
              Start with our 2-minute guide
            </p>

            <IoIosArrowRoundForward />
          </div>
        </div>
      </div>

      {/* ------------------------------ Desktop (900px and up) ------------------------------ */}
      <div className="hidden w-full max-w-[1208px] px-12 pt-9 pb-12 min-[900px]:block">
        <p className="text-[11px] font-bold tracking-wide text-[#522A68] uppercase">
          YOUR WALLET AT A GLANCE
        </p>

        <h1 className="mt-[26px] text-[32px] leading-10 font-bold text-[#21162D]">
          Good morning, Amara
        </h1>

        <p className="mt-[26px] text-[14px] leading-5 text-[#756C7E]">
          Your money. Ready for a world of possibilities.
        </p>

        {/* One column on smaller desktops, two columns from 1180px */}
        <div className="mt-6 grid gap-6 min-[1180px]:grid-cols-[minmax(0,1fr)_416px] min-[1180px]:items-start">
          {/* Balance */}
          <section className="rounded-[22px] bg-[#522A68] p-7 text-white">
            <p className="text-[11px] font-medium">TOTAL BALANCE · USD</p>

            <p className="mt-[22px] text-[48px] leading-none font-bold">
              {balanceUsd}
            </p>

            <p className="mt-6 text-[15px] leading-5 text-white/90">
              {balanceNgn}
            </p>

            <p className="mt-4 text-[11px] text-white/90">
              Demo wallet · Explore with sample funds
            </p>
          </section>

          {/* Move your money */}
          <section className={cardCls}>
            <h2 className="text-[15px] font-semibold text-[#21162D]">
              Move your money
            </h2>

            <div className="mt-3.5 grid grid-cols-2 gap-x-4 gap-y-3">
              <button
                type="button"
                onClick={openAddMoney}
                className="flex h-12 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#522A68] text-[13px] font-semibold text-white"
              >
                <HiPlusSm aria-hidden="true" />
                Add money
              </button>

              {/* Send: opens the Send screen */}
              <button
                type="button"
                onClick={openSend}
                className="flex h-12 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#F6F3F8] text-[13px] font-semibold text-[#522A68]"
              >
                <GoArrowUpRight aria-hidden="true" />
                Send
              </button>

              {/* Receive: opens the Receive screen */}
              <button
                type="button"
                onClick={openReceive}
                className="flex h-12 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#F6F3F8] text-[13px] font-semibold text-[#522A68]"
              >
                <HiMiniArrowDownLeft aria-hidden="true" />
                Receive
              </button>

              {/* Swap: opens the Swap screen */}
              <button
                type="button"
                onClick={openSwap}
                className="flex h-12 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#F6F3F8] text-[13px] font-semibold text-[#522A68]"
              >
                <img src={swap} alt="" className="size-4" />
                Swap
              </button>
            </div>
          </section>

          {/* Your assets */}
          <section className={`${cardCls} min-[900px]:pb-[46px]`}>
            <div className="flex items-start justify-between">
              <h2 className="text-[18px] leading-6 font-semibold text-[#21162D]">
                Your assets
              </h2>
              <p className="text-[12px] font-medium text-[#756C7E]">USD</p>
            </div>

            {/* Each row is a button: USD Coin opens the USDC screen, Ethereum
                opens the first Swap screen. Both look exactly the same. */}
            {assets.map((asset, i) => {
              const rowCls = `flex w-full items-center justify-between gap-4 ${
                i === 0 ? "mt-9" : "mt-14"
              }`;

              const content = (
                <>
                  <span className="flex min-w-0 items-center gap-4">
                    <img
                      src={asset.icon}
                      alt=""
                      className="size-11 shrink-0 rounded-full"
                    />

                    <span className="flex flex-col gap-1">
                      <span className="block text-[15px] font-semibold text-[#21162D]">
                        {asset.name}
                      </span>
                      <span className="block text-[12px] whitespace-nowrap text-[#756C7E]">
                        {asset.network}
                      </span>
                    </span>
                  </span>

                  <span className="flex shrink-0 flex-col gap-1 text-right">
                    <span className="block text-[15px] font-semibold text-[#21162D]">
                      {asset.amount}
                    </span>
                    <span className="block text-[12px] text-[#756C7E]">
                      {asset.value}
                    </span>
                  </span>
                </>
              );

              return (
                <button
                  key={asset.id}
                  type="button"
                  onClick={() => openAsset(asset.id)}
                  className={`${rowCls} cursor-pointer rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-[#522A68]/40`}
                >
                  {content}
                </button>
              );
            })}
          </section>

          {/* The guide */}
          <section className="rounded-2xl bg-[#F6F3F8] p-7">
            <p className="text-[11px] font-bold tracking-wide text-[#522A68] uppercase">
              THE EVERYDAY GUIDE · 2 MIN
            </p>

            <h2 className="mt-3.5 max-w-[230px] text-[24px] leading-[35px] font-bold text-[#522A68]">
              New to digital dollars?
            </h2>

            <p className="mt-4 text-[14px] text-[#756C7E]">
              Start with our 2-minute guide.
            </p>

            <button
              type="button"
              // TODO: point this at your guide
              onClick={() => navigate("/explore")}
              className="mt-5 flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#522A68] text-[14px] font-semibold text-white"
            >
              Explore the guide
              <GoArrowUpRight aria-hidden="true" />
            </button>
          </section>

          {/* Recent activity */}
          <section className={`${cardCls} min-[1180px]:col-span-2`}>
            <div className="flex items-start justify-between gap-4">
              <h2 className="text-[18px] leading-6 font-semibold text-[#21162D]">
                Recent activity
              </h2>

              <button
                type="button"
                onClick={() => navigate("/activity")}
                className="flex h-12 shrink-0 cursor-pointer items-center gap-2 rounded-xl bg-[#F6F3F8] px-5 text-[13px] font-semibold text-[#522A68]"
              >
                View all activity
                <GoArrowRight aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 text-[13px] text-[#522A68] min-[1180px]:grid-cols-[35%_1fr]">
              <p className="flex items-center gap-2">
                <HiMiniArrowDownLeft aria-hidden="true" />
                Received USDC · Base · Yesterday
              </p>
              <p>+1,250 USDC</p>
            </div>
          </section>
        </div>
      </div>
    </>
  );
};

export default Home;
