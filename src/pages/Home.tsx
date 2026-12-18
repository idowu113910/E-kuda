import { useEffect, useState } from "react";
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

// How much one top-up adds (₦150,000 at ₦1,500 / USDC)
const TOPUP_USDC = 100;
const NGN_PER_USDC = 1500;

const fmtNumber = (n: number) => n.toLocaleString("en-US");
const fmtMoney = (n: number) =>
  n.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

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
const TOPUP_DETAILS = [
  { label: "You paid", value: "₦150,000.00" },
  { label: "You received", value: "100.00 USDC" },
  { label: "Status", value: "Completed" },
  { label: "Reference", value: "KD-000184" },
];

// The person you are sending to on the Send screen
const SEND_RECIPIENT = {
  name: "Tobi Adeyemi",
  firstName: "Tobi",
  address: "0×7a2D…9b4F",
  network: "Base",
};

// The three steps listed in the "Your transfer" card on the desktop Send screen
const SEND_STEPS = [
  "Choose your recipient",
  "Enter an amount",
  "Review & send",
];

// The rows of the "Transfer summary" card (used by the next screen)
const SEND_SUMMARY = [
  { label: "Recipient", value: SEND_RECIPIENT.name },
  { label: "Network", value: SEND_RECIPIENT.network },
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
            <Box className="h-28 w-full" />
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
            <Box className="h-[443px] w-full max-w-[648px]" />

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

  const openAddMoney = () => openScreen("addMoney");

  // The Send button (mobile quick action and desktop "Move your money")
  const openSend = () => openScreen("send");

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

  // The Confirm top-up button. Figma: "Set variable", then on to the Money
  // added screen. The balance goes up by the amount that was added.
  const confirmTopUp = () => {
    walletUsdc += TOPUP_USDC;
    setUsdcBalance(walletUsdc);
    openScreen("topUp");
  };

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

  // "Continue with Tobi": on to the next screen of the Send flow
  const continueSend = () => openScreen("sendReview");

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

  // Keeps the screen in step with the browser's and the phone's back button
  useEffect(() => {
    const onPopState = (e: PopStateEvent) => {
      const ms = pendingDissolveMs;
      pendingDissolveMs = undefined;
      dissolve(() => setScreen(readScreen(e.state)), ms);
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
  if (screen === "reviewTransfer") {
    return (
      <ReviewTransfer
        recipientName={SEND_RECIPIENT.name}
        network={SEND_RECIPIENT.network}
        amount="50.00"
        fee="0.02 USDC"
        onBack={backToSendAmount}
        onBackToWallet={backToWallet}
      />
    );
  }

  /* ------------------------------ Send amount screen ------------------------- */
  // The screen "Continue with Tobi" opens (screen name: "sendReview").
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
            <p className="mt-[9px] text-[15px] leading-[22px] font-semibold text-[#522A68]">
              {SEND_RECIPIENT.name} · {SEND_RECIPIENT.network}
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
                <p className="mt-1 text-[15px] leading-6 font-semibold text-[#522A68]">
                  {SEND_RECIPIENT.name} · {SEND_RECIPIENT.network}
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
                  {SEND_SUMMARY.map((row) => (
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

          {/* Wallet address */}
          <div className="mt-[41px] flex min-h-21 flex-col gap-2 rounded-2xl bg-[#F6F3F8] px-4 py-3">
            <h5 className="text-[12px] font-normal text-[#756C7E]">
              Wallet address · {SEND_RECIPIENT.network}
            </h5>
            <p className="text-[18px] font-semibold break-all text-[#522A68]">
              {SEND_RECIPIENT.address}
            </p>
          </div>

          <h4 className="mt-11 text-[11px] font-semibold text-[#756C7E] uppercase">
            Saved recipients
          </h4>

          {/* Saved recipient */}
          <div className="mt-5.5 min-h-22 rounded-2xl bg-[#F6F3F8] px-4 pt-4 pb-5">
            <div className="flex items-center gap-6">
              <RxArrowTopRight
                aria-hidden="true"
                className="relative -top-[3px] size-6 shrink-0 text-[#522A68]"
              />

              <div className="min-w-0">
                <h4 className="truncate text-[16px] font-semibold text-[#21162D]">
                  {SEND_RECIPIENT.name}
                </h4>
                <p className="mt-1.5 truncate text-[12px] font-normal text-[#756C7E]">
                  {SEND_RECIPIENT.address} · {SEND_RECIPIENT.network}
                </p>
              </div>
            </div>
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

          <button
            type="button"
            onClick={continueSend}
            className="mt-[82px] h-13.5 w-full cursor-pointer rounded-[14px] bg-[#522A68] text-[15px] font-semibold text-white"
          >
            Continue with {SEND_RECIPIENT.firstName}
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

              <div className="mt-5 flex h-32 flex-col rounded-2xl bg-[#F6F3F8] p-7">
                <p className="text-[12px] text-[#756C7E]">
                  Wallet address · {SEND_RECIPIENT.network}
                </p>
                <p className="mt-3 text-[36px] leading-none font-bold text-[#522A68]">
                  {SEND_RECIPIENT.address}
                </p>
              </div>

              <h2 className="mt-5 text-[11px] font-semibold text-[#756C7E] uppercase">
                Saved recipients
              </h2>

              <div className="mt-5 rounded-2xl bg-[#F6F3F8] p-7">
                <h3 className="flex items-center gap-2.5 text-[18px] font-semibold text-[#522A68]">
                  <GoArrowUpRight
                    aria-hidden="true"
                    className="size-4 shrink-0"
                  />
                  {SEND_RECIPIENT.name}
                </h3>
                <p className="mt-1 text-[13px] text-[#756C7E]">
                  {SEND_RECIPIENT.address} · {SEND_RECIPIENT.network}
                </p>
              </div>

              <button
                type="button"
                onClick={continueSend}
                className="mt-5 flex h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#522A68] text-[14px] font-semibold text-white"
              >
                Continue with {SEND_RECIPIENT.firstName}
                <GoArrowRight aria-hidden="true" />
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

            <p className="mt-3 text-[34px] font-bold text-[#522A68] max-[321px]:text-[28px]">
              +100.00 USDC
            </p>

            <p className="mt-2 text-[14px] font-normal text-[#756C7E]">
              Added to your wallet on Base
            </p>
          </div>

          <div className="mt-10 w-full rounded-2xl bg-[#F6F3F8] p-6">
            <div className="flex flex-col gap-3">
              {TOPUP_DETAILS.map((row) => (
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

              <p className="mt-[31px] text-[40px] leading-none font-bold text-[#522A68]">
                +100.00 USDC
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
                  {TOPUP_DETAILS.map((row) => (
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
            <div className="min-h-28 w-full rounded-2xl bg-[#F6F3F8] px-6 py-5">
              <h4 className="text-[13px] font-normal text-[#756C7E]">
                You pay
              </h4>

              <p className="mt-1.5 text-[32px] font-semibold text-[#21162D] max-[321px]:text-[26px]">
                ₦150,000
              </p>
            </div>

            <div className="min-h-28 w-full rounded-2xl bg-[#F6F3F8] px-6 py-5">
              <h4 className="text-[13px] font-normal text-[#756C7E]">
                You receive · Base network
              </h4>

              <p className="mt-1.5 text-[32px] font-semibold text-[#21162D] max-[321px]:text-[26px]">
                100.00 USDC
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
            className="mt-20 h-13.5 w-full cursor-pointer rounded-[14px] bg-[#522A68] text-[15px] font-semibold text-white"
          >
            Confirm ₦150,000 top-up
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

              <div className="mt-5 flex h-32 flex-col rounded-2xl bg-[#F6F3F8] p-7">
                <p className="text-[13px] text-[#756C7E]">You pay</p>
                <p className="mt-3 text-[36px] leading-none font-bold text-[#522A68]">
                  ₦150,000
                </p>
              </div>

              <div className="mt-5 flex h-32 flex-col rounded-2xl bg-[#F6F3F8] p-7">
                <p className="text-[13px] text-[#756C7E]">
                  You receive · Base network
                </p>
                <p className="mt-3 text-[36px] leading-none font-bold text-[#522A68]">
                  100.00 USDC
                </p>
              </div>

              <button
                type="button"
                onClick={confirmTopUp}
                className="mt-5 flex h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#522A68] text-[14px] font-semibold text-white"
              >
                Confirm ₦150,000 top-up
                <GoArrowRight aria-hidden="true" />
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
