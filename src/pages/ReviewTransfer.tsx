import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { useNavigate, useOutletContext } from "react-router-dom";
import { GoArrowLeft, GoArrowRight } from "react-icons/go";
import back from "../assets/back.svg";
import box from "../assets/checkbox.svg";
import type { LayoutContext } from "../layout/AppLayout";

type ReviewTransferProps = {
  recipientName: string;
  network: string; // "Base" or "Base network"
  amount: string; // "50.00"
  fee: string; // "0.02 USDC"
  available?: number; // the USDC balance. If left out, the balance check is skipped
  address?: string; // the recipient's wallet address (a sample shows if left out)
  onBack: () => void; // back to Send amount
  onConfirm?: () => void; // called when Confirm & send goes through
  onBackToWallet?: () => void; // back to Home (used by the Transfer complete screen)
};

// A sample address, shown until the parent passes the real one
const SAMPLE_ADDRESS = "0x7a2D94A0c10C9Bf8E24552bA6670D3e6F1209b4F";

// On mobile the address is split onto two lines after this many characters,
// like the design. On desktop it stays on one line.
const MOBILE_BREAK = 26;

const ARRIVAL = "Under a minute";

// The note shown on the Transfer complete screen
const TRANSFER_NOTE = "For the weekend";

// Shared look of the cards on desktop
const cardCls = "rounded-2xl border border-[#EDE9F1] bg-white p-7";

// The desktop layout, the same as the other screens on the Home page. Content
// sits against the left edge. The left card is always 648px wide; the right
// column sits beside it from 1400px, and below that the cards stack
// (left-aligned, 648px).
const twoColGrid =
  "grid gap-6 min-[1400px]:grid-cols-[648px_minmax(0,1fr)] min-[1400px]:items-start";
const leftCell = "w-full max-w-[648px]";
const rightCell = "w-full max-w-[648px] min-[1400px]:max-w-none";
const leftCardCls = `${cardCls} ${leftCell}`;
const rightColCls =
  "flex w-full max-w-[648px] flex-col gap-5 min-[1400px]:max-w-none";

// How long the wireframe stays on screen (milliseconds)
const WIREFRAME_MS = 1200;

// Lives outside the component, so it resets on a browser refresh but not when
// you move between screens. That way the wireframe shows once per refresh.
let wireframeShown = false;

/* ------------------------------- Dissolve ------------------------------- */

// Figma interaction: Dissolve · Ease out · 200ms (same as the Home page)
const DISSOLVE_MS = 200;
const DISSOLVE_EASING = "ease-out";

// Adds the timing above once, so the animation never depends on a CSS file
const ensureDissolveStyle = () => {
  if (document.getElementById("dissolve-style")) return;
  const style = document.createElement("style");
  style.id = "dissolve-style";
  style.textContent = `::view-transition-group(root),::view-transition-old(root),::view-transition-new(root){animation-duration:${DISSOLVE_MS}ms;animation-timing-function:${DISSOLVE_EASING};}`;
  document.head.appendChild(style);
};

// Crossfades from the current screen to the next one
const dissolve = (update: () => void) => {
  if (
    !document.startViewTransition ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    update(); // older browsers, or reduced motion: switch without the animation
    return;
  }
  ensureDissolveStyle();
  // flushSync makes React render the new screen immediately, so it can be faded in
  document.startViewTransition(() => flushSync(update));
};

/* -------------------------------- Helpers -------------------------------- */

// "1,250.50" -> 1250.5, "0.02 USDC" -> 0.02 (anything unreadable counts as 0)
const toNumber = (value: string) => {
  const n = parseFloat(value.replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
};

// Adds the coin name if it isn't there yet
const withUnit = (value: string) =>
  /usdc/i.test(value) ? value : `${value} USDC`;

// Amount plus fee, worked out in whole millionths so there are no decimal errors
const totalMicro = (amount: string, fee: string) =>
  Math.round(toNumber(amount) * 1e6) + Math.round(toNumber(fee) * 1e6);

const formatTotal = (amount: string, fee: string) =>
  (totalMicro(amount, fee) / 1e6).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 6,
  });

/* -------------------------------- Wireframe -------------------------------- */

const Bar = ({ className = "" }: { className?: string }) => (
  <div className={`rounded-[3px] bg-[#D9D9D9] ${className}`} />
);

const Box = ({ className = "" }: { className?: string }) => (
  <div className={`rounded-2xl bg-[#F0F0F0] ${className}`} />
);

// Loading placeholder. It uses the same sizes and spacing as the real screen,
// so nothing jumps when the screen appears.
const ReviewWireframe = () => (
  <div
    role="status"
    aria-busy="true"
    className="animate-pulse motion-reduce:animate-none"
  >
    <span className="sr-only">Loading</span>

    {/* ------------------------- Mobile + tablet ------------------------- */}
    <div className="mx-auto w-full max-w-[520px] p-6 max-[321px]:px-4 min-[900px]:hidden">
      <div className="flex items-center gap-3">
        <Box className="size-[38px] shrink-0 rounded-xl" />
        <Bar className="h-[9px] w-28" />
      </div>

      <div className="mt-10 flex h-[19.5px] items-center">
        <Bar className="h-[7px] w-32" />
      </div>

      <div className="mt-5 flex h-9 items-center">
        <Bar className="h-8 w-[62%]" />
      </div>

      <div className="mt-[17px] flex h-[19.5px] items-center">
        <Bar className="h-[7px] w-28" />
      </div>

      <Box className="mt-8 h-30 w-full" />
      <Box className="mt-6 h-47.25 w-full" />
      <Box className="mt-6 h-[83px] w-full" />

      <Bar className="mt-12 h-13.5 w-full rounded-[14px]" />
    </div>

    {/* ---------------------------- Desktop ---------------------------- */}
    <div className="hidden w-full max-w-[1208px] px-12 pt-9 pb-12 min-[900px]:block">
      <Box className="h-[52px] w-[94px] rounded-xl" />

      <div className="mt-[26px] flex h-10 items-center">
        <Bar className="h-8 w-[min(420px,70%)]" />
      </div>

      <div className={`mt-[26px] ${twoColGrid}`}>
        <Box className={`h-[535px] ${leftCell}`} />
        <Box className={`h-[276px] ${rightCell}`} />
      </div>
    </div>
  </div>
);

/* ---------------------------- Review transfer ---------------------------- */

const ReviewTransfer = ({
  recipientName,
  network,
  amount,
  fee,
  available,
  address = SAMPLE_ADDRESS,
  onBack,
  onConfirm,
  onBackToWallet,
}: ReviewTransferProps) => {
  const navigate = useNavigate();

  // The desktop top bar (in AppLayout) shows the name of the current screen
  const layout = useOutletContext<LayoutContext | undefined>();
  const setTitle = layout?.setTitle;

  const [loading, setLoading] = useState(!wireframeShown);

  // false = the Review transfer screen, true = the Transfer complete screen
  // after "Confirm & send". Both live inside this component, on the same page.
  const [confirmed, setConfirmed] = useState(false);

  // true when the balance doesn't cover the amount plus the fee
  const [insufficient, setInsufficient] = useState(false);

  // Hides the wireframe after a moment
  useEffect(() => {
    if (!loading) return;
    const timer = setTimeout(() => {
      wireframeShown = true;
      setLoading(false);
    }, WIREFRAME_MS);
    return () => clearTimeout(timer);
  }, [loading]);

  // Tells the desktop top bar which screen this is. When this component goes
  // away, Home sets the title for the next screen itself.
  useEffect(() => {
    setTitle?.(confirmed ? "Transfer complete" : "Review transfer");
  }, [confirmed, setTitle]);

  // The Confirm & send button (mobile and desktop). Figma: On click ·
  // Conditional. If the balance covers the amount plus the fee, the Transfer
  // complete screen dissolves in. If not, this screen stays and shows a message.
  const handleConfirm = () => {
    const enough =
      available === undefined ||
      Math.round(available * 1e6) >= totalMicro(amount, fee);

    if (!enough) {
      setInsufficient(true);
      return;
    }

    setInsufficient(false);
    onConfirm?.();
    dissolve(() => {
      setConfirmed(true);
      window.scrollTo(0, 0);
    });
  };

  if (loading) return <ReviewWireframe />;

  // The values shared by the screens below
  const amountText = withUnit(amount);
  const feeText = withUnit(fee);
  const totalText = `${formatTotal(amount, fee)} USDC`;

  // "Base" and "Base network" both end up as "Base network"
  const networkLabel = /network$/i.test(network)
    ? network
    : `${network} network`;
  const note = `${networkLabel} · Fees are estimates`;

  // "Base network" -> "Base" (used under the amount on Transfer complete)
  const networkShort = network.replace(/\s*network$/i, "");
  const recipientLine = `${recipientName} · ${networkShort}`;

  /* ------------------------- Transfer complete screen ------------------------- */
  // The screen "Confirm & send" opens. It lives in this same component and page.
  if (confirmed) {
    // The rows of the receipt, shared by the mobile and desktop layouts
    const receiptRows = [
      { label: "Status", value: "Completed" },
      { label: "Network fee", value: feeText },
      { label: "Total deducted", value: totalText },
      { label: "Note", value: TRANSFER_NOTE },
    ];

    return (
      <>
        {/* ------------------------ Mobile + tablet (below 900px) ------------------------ */}
        <div className="mx-auto w-full max-w-[520px] p-6 max-[321px]:px-4 min-[900px]:hidden">
          <div className="flex items-center gap-3">
            {/* Back button: returns to the Review transfer screen */}
            <button
              type="button"
              onClick={() => dissolve(() => setConfirmed(false))}
              aria-label="Back"
              className="cursor-pointer"
            >
              <img src={back} alt="" />
            </button>

            <h2 className="text-[17px] font-semibold text-[#21162D]">
              Transfer complete
            </h2>
          </div>

          <div className="mt-18 flex flex-col items-center justify-center gap-4 text-center">
            <img src={box} alt="" className="size-24" />

            <h1 className="text-[30px] font-bold text-[#21162D] max-[321px]:text-[26px]">
              Sent with love.
            </h1>

            <p className="text-[32px] font-bold break-all text-[#522A68] max-[321px]:text-[28px]">
              {amountText}
            </p>

            <p className="text-[14px] font-normal text-[#756C7E]">
              {recipientLine}
            </p>
          </div>

          <div className="mt-12 min-h-42.75 w-full rounded-2xl bg-[#F6F3F8] p-5">
            <div className="flex flex-col gap-4">
              {receiptRows.map((row) => (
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

          <p className="mt-12 text-center text-[13px] font-normal text-[#756C7E]">
            Your receipt is waiting in Activity.
          </p>

          <button
            type="button"
            onClick={onBackToWallet}
            className="mt-30 h-13.5 w-full cursor-pointer rounded-[14px] bg-[#522A68] text-[15px] font-semibold text-white hover:bg-[#431F57]"
          >
            Back to wallet
          </button>
        </div>

        {/* ------------------------------ Desktop (900px and up) ------------------------------ */}
        <div className="hidden w-full max-w-[1208px] px-12 pt-9 pb-12 min-[900px]:block">
          <button
            type="button"
            onClick={onBackToWallet}
            className="flex h-[52px] cursor-pointer items-center gap-2 rounded-xl bg-[#F6F3F8] px-5 text-[14px] font-semibold text-[#522A68]"
          >
            <GoArrowLeft aria-hidden="true" />
            Wallet
          </button>

          <h1 className="mt-[26px] text-[32px] leading-10 font-bold text-[#21162D]">
            Transfer complete
          </h1>

          {/* The left card is always 648px wide. The right column sits beside
              it from 1400px; below that the cards stack. */}
          <div className={`mt-[26px] ${twoColGrid}`}>
            {/* The result */}
            <section className={leftCardCls}>
              <img src={box} alt="" className="size-[72px]" />

              <h2 className="mt-[22px] text-[32px] leading-10 font-bold text-[#21162D]">
                Sent with love.
              </h2>

              <p className="mt-[31px] text-[40px] leading-none font-bold break-all text-[#522A68]">
                {amountText}
              </p>

              <p className="mt-[29px] text-[14px] leading-5 text-[#756C7E]">
                {recipientLine}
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
                  Your transfer receipt
                </h2>

                <div className="mt-[18px] flex flex-col gap-[21px]">
                  {receiptRows.map((row) => (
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
                  Your money, in motion.
                </h2>
                <p className="mt-[7px] text-[14px] leading-5 text-[#756C7E]">
                  Your receipt is waiting in Activity.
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

  // The rows of the summary, shared by the mobile and desktop layouts
  const rows = [
    { label: "Amount", value: amountText },
    { label: "Network fee", value: feeText },
    { label: "Total deducted", value: totalText },
    { label: "Estimated arrival", value: ARRIVAL },
  ];

  // The message for the "not enough USDC" branch (unstyled, placeholder text)
  const insufficientMessage = insufficient ? (
    <p role="alert">Not enough USDC to cover the amount and the network fee.</p>
  ) : null;

  return (
    <>
      {/* ------------------------ Mobile + tablet (below 900px) ------------------------ */}
      <div className="mx-auto w-full max-w-[520px] p-6 max-[321px]:px-4 min-[900px]:hidden">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            className="cursor-pointer"
          >
            <img src={back} alt="" />
          </button>

          <h1 className="text-[17px] font-semibold text-[#21162D]">
            Review transfer
          </h1>
        </div>

        <p className="mt-10 text-[13px] font-normal text-[#756C7E] uppercase">
          YOU’RE SENDING
        </p>

        <p className="mt-5 text-[36px] leading-none font-bold text-[#21162D] max-[321px]:text-[30px]">
          {amountText}
        </p>

        <p className="mt-[17px] text-[13px] font-normal break-words text-[#756C7E]">
          To {recipientName}
        </p>

        {/* The address: two lines on mobile, like the design */}
        <section className="mt-8 min-h-30 w-full rounded-2xl bg-[#F6F3F8] p-4">
          <h2 className="text-[12px] leading-[18px] font-normal text-[#756C7E]">
            Base wallet address
          </h2>

          <p className="mt-2 text-[14px] leading-5 font-medium break-all text-[#522A68]">
            {address.slice(0, MOBILE_BREAK)}
            {address.length > MOBILE_BREAK && <br />}
            {address.slice(MOBILE_BREAK)}
          </p>
        </section>

        {/* The summary */}
        <section className="mt-6 w-full rounded-2xl bg-[#F6F3F8] px-4 pt-4.5 pb-2">
          <div className="flex flex-col gap-[21px]">
            {rows.map((row) => (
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

          <p className="mt-3 text-[11px] leading-4 font-normal text-[#756C7E]">
            {note}
          </p>
        </section>

        {/* The warning */}
        <section className="mt-6 w-full rounded-2xl bg-[#F6F3F8] px-4 pt-3.5 pb-1.5">
          <h2 className="text-[14px] leading-5 font-semibold text-[#522A68]">
            Check once. Check again.
          </h2>
          <p className="mt-[7px] text-[12px] leading-[18px] font-normal text-[#756C7E]">
            Crypto transfers can’t be undone. Confirm the address and network
            with your recipient.
          </p>
        </section>

        <button
          type="button"
          onClick={handleConfirm}
          className="mt-12 h-13.5 w-full cursor-pointer rounded-[14px] bg-[#522A68] text-[15px] font-semibold text-white hover:bg-[#431F57]"
        >
          Confirm & send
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
          Back
        </button>

        <h1 className="mt-[26px] text-[32px] leading-10 font-bold text-[#21162D]">
          Review your transfer
        </h1>

        {/* The left card is always 648px wide. The right column sits beside it
            from 1400px; below that the cards stack. */}
        <div className={`mt-[26px] ${twoColGrid}`}>
          {/* What you're sending */}
          <section className={leftCardCls}>
            <p className="text-[11px] leading-[18px] font-normal text-[#756C7E] uppercase">
              YOU’RE SENDING
            </p>

            <p className="mt-[27px] text-[44px] leading-none font-bold text-[#522A68]">
              {amountText}
            </p>

            <p className="mt-[27px] text-[16px] leading-6 font-semibold break-words text-[#21162D]">
              To {recipientName}
            </p>

            <div className="mt-5 rounded-2xl bg-[#F6F3F8] p-7">
              <h2 className="text-[12px] leading-[18px] font-normal text-[#756C7E]">
                Base wallet address
              </h2>

              <p className="mt-[7px] text-[14px] leading-5 font-medium break-all text-[#522A68]">
                {address}
              </p>
            </div>

            <div className="mt-5 rounded-2xl bg-[#F6F3F8] p-7">
              <h2 className="text-[15px] leading-5 font-semibold text-[#522A68]">
                Check once. Check again.
              </h2>
              <p className="mt-2.5 text-[14px] leading-[19px] font-normal text-[#756C7E]">
                Crypto transfers can’t be undone. Confirm the address and
                network with your recipient.
              </p>
            </div>

            <button
              type="button"
              onClick={handleConfirm}
              className="mt-5 flex h-13 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#522A68] text-[14px] font-semibold text-white hover:bg-[#431F57]"
            >
              Confirm & send
              <GoArrowRight aria-hidden="true" />
            </button>

            {insufficientMessage}
          </section>

          {/* The summary */}
          <section className={`${cardCls} ${rightCell}`}>
            <h2 className="text-[18px] leading-7 font-semibold text-[#21162D]">
              Transfer summary
            </h2>

            <div className="mt-[18px] flex flex-col gap-[21px]">
              {rows.map((row) => (
                <div key={row.label} className="flex justify-between gap-4">
                  <p className="text-[13px] leading-[18px] text-[#756C7E]">
                    {row.label}
                  </p>
                  <p className="text-right text-[13px] leading-[18px] font-medium text-[#21162D]">
                    {row.value}
                  </p>
                </div>
              ))}

              <p className="text-[11px] leading-4 text-[#756C7E]">{note}</p>
            </div>
          </section>
        </div>
      </div>
    </>
  );
};

export default ReviewTransfer;
