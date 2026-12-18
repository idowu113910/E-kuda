import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { useNavigate, useOutletContext } from "react-router-dom";
import { GoArrowDown, GoArrowLeft, GoArrowRight } from "react-icons/go";
import { IoArrowDownSharp } from "react-icons/io5";
import back from "../assets/back.svg";
import swap from "../assets/Swap direction.svg";
import type { LayoutContext } from "../layout/AppLayout";
import mark from "../assets/checkbox.svg";

type SwapProps = {
  onBack: () => void; // back to Home
  // The "Back to wallet" buttons on the Swap complete screen. Home passes a
  // version that dissolves in 180ms (Figma). If left out, onBack is used.
  onBackToWallet?: () => void;
  available?: number; // the USDC balance. If left out, the balance check is skipped
};

// The Swap flow. Home shows it (same page, same route) when the Swap button
// is tapped. It has its own screens inside it:
//   1. first screen  ("Simple swaps. More possibilities.", styled)
//   2. Review swap screen ("Your swap, at a glance")
//   3. Swap complete screen ("A fresh balance.", shown after "Confirm swap")
type SwapStep = 1 | 2 | 3;

// What the swap costs: the amount plus the network fee (USDC)
const SWAP_AMOUNT = 100;
const SWAP_FEE = 0.02;

// The rows of the quote on the first screen
const SWAP_QUOTE = [
  { label: "Example rate", value: "1 ETH = 2,000 USDC" },
  { label: "Slippage tolerance", value: "0.5%" },
  { label: "Network fee", value: "0.02 USDC" },
];

// The rows of the Review swap screen
const REVIEW_ROWS = [
  { label: "Network", value: "Base" },
  { label: "Minimum received", value: "0.04975 ETH" },
  { label: "Slippage tolerance", value: "0.5%" },
  { label: "Network fee", value: "0.02 USDC" },
  { label: "Total deducted", value: "100.02 USDC" },
];

// The rows of the receipt on the Swap complete screen
const COMPLETE_ROWS = [
  { label: "You paid", value: "100.00 USDC" },
  { label: "You received", value: "0.05 ETH" },
  { label: "Network fee", value: "0.02 USDC" },
  { label: "Status", value: "Completed" },
];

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

/* ------------------------------- Review swap ------------------------------- */

type ReviewSwapProps = {
  onBack: () => void; // back to the first Swap screen
  onConfirmed: () => void; // the swap went through: show the next screen
  available?: number; // the USDC balance. If left out, the balance check is skipped
};

const ReviewSwap = ({ onBack, onConfirmed, available }: ReviewSwapProps) => {
  const [loading, setLoading] = useState(!reviewWireframeShown);

  // true when the balance doesn't cover the amount plus the fee
  const [insufficient, setInsufficient] = useState(false);

  // The Confirm swap buttons (mobile and desktop). Figma: On click ·
  // Conditional. If the balance covers the amount plus the fee, the next
  // screen dissolves in. If not, this screen stays and shows a message.
  const handleConfirm = () => {
    const enough =
      available === undefined ||
      Math.round(available * 1e6) >=
        Math.round(SWAP_AMOUNT * 1e6) + Math.round(SWAP_FEE * 1e6);

    if (!enough) {
      setInsufficient(true);
      return;
    }

    setInsufficient(false);
    onConfirmed();
  };

  // The message for the "not enough USDC" branch (unstyled, placeholder text)
  const insufficientMessage = insufficient ? (
    <p role="alert">Not enough USDC to cover the swap and the network fee.</p>
  ) : null;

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
          aria-label="Back"
          className="cursor-pointer flex gap-3 items-center"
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
          <h1 className="text-[31px] font-bold text-[#21162D]">100 USDC</h1>

          <IoArrowDownSharp className="text-[#9C7ACE]" />

          <h2 className="text-[31px] font-bold text-[#522A68]">≈ 0.05 ETH</h2>
        </div>

        <div className="mt-8 h-57.5 w-full rounded-2xl bg-[#F6F3F8] p-6">
          <div className="flex flex-col gap-4">
            {REVIEW_ROWS.map((row) => (
              <div key={row.label} className="flex justify-between">
                <h5 className="text-[13px] font-normal text-[#756C7E]">
                  {row.label}
                </h5>
                <p className="text-[13px] font-medium text-[#21162D]">
                  {row.value}
                </p>
              </div>
            ))}

            <p className="text-[11px] font-normal text-[#756C7E]">
              Illustrative quote · Route: USDC → ETH
            </p>
          </div>
        </div>

        <div className="mt-6 h-26.5 w-full rounded-2xl bg-[#F6F3F8] p-4">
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
          className="mt-8 h-13.5 w-full cursor-pointer rounded-[14px] bg-[#522A68] text-[15px] font-semibold text-white"
        >
          Confirm swap
        </button>

        {insufficientMessage}
      </div>

      {/* ------------------------------ Desktop (900px and up) ------------------------------ */}
      <div className="hidden w-full max-w-[1208px] px-12 pt-9 pb-12 min-[900px]:block">
        <button
          type="button"
          onClick={onBack}
          className="flex h-[52px] cursor-pointer items-center gap-2 rounded-xl bg-[#F6F3F8] px-5 text-[14px] font-semibold text-[#522A68]"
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

            <p className="mt-[30px] text-[40px] leading-none font-bold text-[#21162D]">
              100 USDC
            </p>

            <GoArrowDown
              aria-hidden="true"
              className="-ml-px mt-8 size-[25px] text-[#522A68]"
            />

            <p className="mt-[35px] text-[40px] leading-none font-bold text-[#522A68]">
              ≈ 0.05 ETH
            </p>

            <p className="mt-[29px] text-[12px] leading-4 text-[#756C7E]">
              Illustrative quote · Route: USDC → ETH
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
              className="mt-5 flex h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#522A68] text-[14px] font-semibold text-white"
            >
              Confirm swap
              <GoArrowRight aria-hidden="true" />
            </button>

            {insufficientMessage}
          </section>

          <div className={rightColCls}>
            <section className={`${cardCls} pb-[29px]`}>
              <h2 className="text-[18px] leading-7 font-semibold text-[#21162D]">
                Swap summary
              </h2>

              <div className="mt-[18px] flex flex-col gap-[21px]">
                {REVIEW_ROWS.map((row) => (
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
  onBack: () => void; // the back arrow on phones: back to Review swap
  onBackToWallet: () => void; // the Back to wallet buttons: back to Home
};

const SwapComplete = ({ onBack, onBackToWallet }: SwapCompleteProps) => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(!completeWireframeShown);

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

        <p className="mt-5 text-center text-[34px] leading-10 font-bold text-[#522A68] max-[321px]:text-[28px]">
          +0.05 ETH
        </p>

        <p className="mt-4 text-center text-[14px] leading-5 font-normal text-[#756C7E]">
          Your swap is complete on Base.
        </p>

        {/* The receipt */}
        <section className="mt-[54px] w-full rounded-2xl bg-[#F6F3F8] px-4 pt-[18px] pb-5">
          <div className="flex flex-col gap-5">
            {COMPLETE_ROWS.map((row) => (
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

            <p className="mt-[31px] text-[40px] leading-none font-bold text-[#522A68]">
              +0.05 ETH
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
                {COMPLETE_ROWS.map((row) => (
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

const Swap = ({ onBack, onBackToWallet, available }: SwapProps) => {
  const [step, setStep] = useState<SwapStep>(1);

  // The desktop top bar (in AppLayout) shows the name of the current screen
  const layout = useOutletContext<LayoutContext | undefined>();
  const setTitle = layout?.setTitle;
  useEffect(() => {
    setTitle?.(
      step === 1 ? "Swap crypto" : step === 2 ? "Review swap" : "Swap complete",
    );
  }, [step, setTitle]);

  // The Review swap buttons (mobile and desktop). Figma: On click · Navigate
  // to "Review swap" · Dissolve · Ease out · 200ms
  const reviewSwap = () =>
    dissolve(() => {
      setStep(2);
      window.scrollTo(0, 0);
    });

  /* ---------------------------- Screen 1: the swap --------------------------- */
  if (step === 1) {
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
              <p className="min-w-0 text-[36px] leading-[48px] font-semibold text-[#21162D] max-[321px]:text-[30px]">
                100.00
              </p>
              <p className="shrink-0 text-[18px] font-semibold text-[#522A68]">
                USDC
              </p>
            </div>

            <p className="mt-[11px] text-[12px] font-normal text-[#756C7E]">
              Available: 1250 USDC
            </p>
          </div>

          {/* The swap direction arrow (your picture) */}
          <img src={swap} alt="" className="mx-auto my-3 size-12" />

          {/* You receive */}
          <div className="w-full rounded-[20px] bg-[#F6F3F8] px-4 pt-4 pb-2.5">
            <h4 className="text-[13px] font-normal text-[#756C7E]">
              You receive · estimated
            </h4>

            <div className="mt-4 flex items-center justify-between gap-3">
              <p className="min-w-0 text-[36px] leading-[48px] font-semibold text-[#21162D] max-[321px]:text-[30px]">
                0.05
              </p>
              <p className="shrink-0 text-[18px] font-semibold text-[#522A68]">
                ETH
              </p>
            </div>

            <p className="mt-1 text-[12px] font-normal text-[#756C7E]">
              Ethereum on Base
            </p>
          </div>

          {/* Quote */}
          <div className="mt-[25px] w-full rounded-[20px] bg-[#F6F3F8] px-4 pt-4 pb-2.5">
            <div className="flex flex-col gap-[14.5px]">
              {SWAP_QUOTE.map((row) => (
                <div key={row.label} className="flex justify-between gap-4">
                  <h5 className="text-[13px] font-normal text-[#756C7E]">
                    {row.label}
                  </h5>
                  <p className="text-right text-[13px] font-medium text-[#21162D]">
                    {row.value}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <p className="mt-[38px] text-[13px] font-normal text-[#756C7E]">
            Illustrative quote · Not a live market price.
          </p>

          {/* Button: sits right under the note, not pushed to the bottom */}
          <button
            type="button"
            onClick={reviewSwap}
            className="mt-10 h-13.5 w-full cursor-pointer rounded-[14px] bg-[#522A68] text-[15px] font-semibold text-white"
          >
            Review swap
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
                <div className="flex justify-between gap-4 text-[13px]">
                  <p className="text-[#756C7E]">You pay</p>
                  <p className="font-medium text-[#21162D]">USDC</p>
                </div>

                <p className="mt-3.5 text-[40px] leading-none font-bold text-[#21162D]">
                  100.00
                </p>

                <p className="mt-3 text-[12px] text-[#756C7E]">
                  Available: 1250 USDC
                </p>
              </div>

              <GoArrowDown
                aria-hidden="true"
                className="mx-auto my-[27.5px] size-5 text-[#522A68]"
              />

              {/* You receive */}
              <div className="flex h-40 flex-col rounded-2xl bg-[#F6F3F8] p-7">
                <div className="flex justify-between gap-4 text-[13px]">
                  <p className="text-[#756C7E]">You receive · estimated</p>
                  <p className="font-medium text-[#21162D]">ETH</p>
                </div>

                <p className="mt-3.5 text-[40px] leading-none font-bold text-[#522A68]">
                  0.05
                </p>

                <p className="mt-3 text-[12px] text-[#756C7E]">
                  Ethereum on Base
                </p>
              </div>

              <button
                type="button"
                onClick={reviewSwap}
                className="mt-5 flex h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#522A68] text-[14px] font-semibold text-white"
              >
                Review swap
                <GoArrowRight aria-hidden="true" />
              </button>
            </section>

            {/* The quote and the reminder */}
            <div className={rightColCls}>
              <section className={cardCls}>
                <h2 className="text-[18px] leading-6 font-semibold text-[#21162D]">
                  Your quote
                </h2>

                <div className="mt-6 flex flex-col gap-[21px]">
                  {SWAP_QUOTE.map((row) => (
                    <div key={row.label} className="flex justify-between gap-4">
                      <p className="text-[13px] leading-[18px] text-[#756C7E]">
                        {row.label}
                      </p>
                      <p className="text-right text-[13px] leading-[18px] font-medium text-[#21162D]">
                        {row.value}
                      </p>
                    </div>
                  ))}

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
      </>
    );
  }

  // Goes to another screen of the flow with the dissolve
  const goTo = (next: SwapStep) =>
    dissolve(() => {
      setStep(next);
      window.scrollTo(0, 0);
    });

  /* ------------------------- Screen 3: Swap complete ------------------------- */
  // The screen "Confirm swap" opens (when the balance covers the swap).
  // Its Back to wallet buttons use onBackToWallet (Dissolve · Ease out · 180ms).
  if (step === 3) {
    return (
      <SwapComplete
        onBack={() => goTo(2)}
        onBackToWallet={onBackToWallet ?? onBack}
      />
    );
  }

  /* ------------------------- Screen 2: Review swap -------------------------- */
  return (
    <ReviewSwap
      onBack={() => goTo(1)}
      onConfirmed={() => goTo(3)}
      available={available}
    />
  );
};

export default Swap;
