import back from "../assets/back.svg";
import usdc from "../assets/USDC.svg";
import { HiPlus } from "react-icons/hi";
import { GoArrowLeft } from "react-icons/go";
import { TfiArrowTopRight } from "react-icons/tfi";
import { RxArrowBottomLeft } from "react-icons/rx";
import swap from "../assets/swap2.svg";
import { useState } from "react";
import Receive from "./Receive";
import Swap from "./Swap";

type UsdcProps = {
  onBack: () => void; // back to Home
  balance?: number; // the USDC balance, passed in from Home
  onBuy?: () => void; // the Buy button: opens the Add Money screen on Home
  onSend?: () => void; // the Send button: opens the Send to screen on Home
  // Not used any more: Receive and Swap now open right here, inside this screen
  onReceive?: () => void;
};

// The four quick actions under the balance
const ACTIONS = ["Buy", "Send", "Receive", "Swap"] as const;

// Shared widths of the desktop layout. The left card is 672px and the right
// card 424px (gap 16px) from 1180px. Below that everything stacks and is
// capped at 672px, so the cards never stretch too wide.
const desktopCol = "w-full max-w-[672px] min-[1180px]:max-w-none";
const cardCls = "rounded-2xl border border-[#EDE9F1] bg-white";

/* ------------------------------- Wireframe -------------------------------- */

const Bar = ({ className = "" }: { className?: string }) => (
  <div className={`rounded-[3px] bg-[#D9D9D9] ${className}`} />
);

const Box = ({ className = "" }: { className?: string }) => (
  <div className={`rounded-2xl bg-[#F0F0F0] ${className}`} />
);

// Loading placeholder. It uses the same sizes and spacing as the real screen,
// so nothing jumps when the screen appears. Home shows it on a browser refresh.
export const UsdcWireframe = () => (
  <div
    role="status"
    aria-busy="true"
    className="animate-pulse motion-reduce:animate-none"
  >
    <span className="sr-only">Loading</span>

    {/* ---------------------- Mobile + tablet (below 900px) ---------------------- */}
    <div className="mx-auto w-full max-w-[520px] p-6 max-[321px]:px-4 min-[900px]:hidden">
      <div className="-mt-[3px] flex items-center gap-3">
        <Box className="size-[38px] shrink-0 rounded-xl" />
        <Bar className="h-[9px] w-24" />
      </div>

      <div className="mt-[39px] flex items-center gap-4">
        <div className="size-16 shrink-0 rounded-full bg-[#F0F0F0]" />
        <div className="flex flex-col gap-1.5">
          <div className="flex h-[28.5px] items-center">
            <Bar className="h-4 w-32" />
          </div>
          <div className="flex h-[19.5px] items-center">
            <Bar className="h-[7px] w-28" />
          </div>
        </div>
      </div>

      <Box className="mt-9 h-36.5 w-full rounded-[18px]" />

      <div className="mt-[26px] grid grid-cols-4 gap-[11px]">
        {Array.from({ length: 4 }, (_, i) => (
          <Box key={i} className="h-20 w-full" />
        ))}
      </div>

      <div className="mt-10 flex h-[28.5px] items-center">
        <Bar className="h-4 w-40" />
      </div>
      <div className="mt-5 flex flex-col">
        {["w-[85%]", "w-[90%]", "w-[70%]"].map((w) => (
          <div key={w} className="flex h-[18px] items-center">
            <Bar className={`h-[7px] ${w}`} />
          </div>
        ))}
      </div>

      <Box className="mt-[34.5px] h-18 w-full max-[321px]:h-[85px]" />
    </div>

    {/* ------------------------- Desktop (900px and up) ------------------------- */}
    <div className="hidden w-full max-w-[1208px] px-12 pt-9 pb-12 min-[900px]:block">
      <div className="flex h-4 items-center">
        <Bar className="h-[7px] w-28" />
      </div>
      <div className="mt-[26px] flex h-10 items-center">
        <Bar className="h-8 w-[min(137px,70%)]" />
      </div>
      <div className="mt-[26px] flex h-5 items-center">
        <Bar className="h-[7px] w-[min(174px,70%)]" />
      </div>

      <div className="mt-6 grid gap-4 min-[1180px]:grid-cols-[minmax(0,1fr)_424px] min-[1180px]:items-start">
        <Box className={`h-[310px] ${desktopCol}`} />
        <Box className={`h-[138px] min-[1180px]:h-[158px] ${desktopCol}`} />
      </div>

      <Box className={`mt-6 h-[113px] ${desktopCol}`} />

      <Box className="mt-6 h-12 w-[152px] rounded-xl" />
    </div>
  </div>
);

/* --------------------------------- Screen --------------------------------- */

const Usdc = ({ onBack, balance = 1250, onBuy, onSend }: UsdcProps) => {
  // Mobile shows the plain number (1250), desktop adds the comma and cents
  const amount = String(balance);
  const amountComma = balance.toLocaleString("en-US");
  const dollars = balance.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  // true while the Receive / Swap component is showing inside this screen
  const [showReceive, setShowReceive] = useState(false);
  const [showSwap, setShowSwap] = useState(false);

  // What each quick action does
  const actionHandlers = {
    Buy: onBuy,
    Send: onSend,
    Receive: () => setShowReceive(true),
    Swap: () => setShowSwap(true),
  };

  // The icon of each quick action
  const icons = {
    Buy: <HiPlus aria-hidden="true" />,
    Send: <TfiArrowTopRight aria-hidden="true" />,
    Receive: <RxArrowBottomLeft aria-hidden="true" />,
    Swap: <img src={swap} alt="" className="size-6 max-w-none" />,
  };

  // Receive, shown from here. Back returns to this screen, Done goes back to
  // the home page.
  if (showReceive) {
    return <Receive onBack={() => setShowReceive(false)} onDone={onBack} />;
  }

  // Swap (its first screen "Swap crypto"), shown from here. Back returns to
  // this screen, "Back to wallet" on the Swap complete screen goes to Home.
  if (showSwap) {
    return (
      <Swap
        onBack={() => setShowSwap(false)}
        onBackToWallet={onBack}
        available={balance}
      />
    );
  }

  return (
    <>
      {/* ------------------------ Mobile + tablet (below 900px) ------------------------ */}
      <div className="mx-auto w-full max-w-[520px] p-6 max-[321px]:px-4 min-[900px]:hidden">
        <button
          type="button"
          onClick={onBack}
          className="-mt-[3px] flex cursor-pointer items-center gap-3"
        >
          <img src={back} alt="" />
          <h2 className="text-[17px] font-semibold text-[#21162D]">USD Coin</h2>
        </button>

        <div className="mt-[39px] flex items-center gap-4">
          <img src={usdc} alt="" className="size-16 shrink-0" />

          <div className="flex min-w-0 flex-col gap-1.5">
            <h1 className="text-[19px] font-semibold text-[#21162D]">
              USDC · Base
            </h1>
            <p className="text-[13px] font-normal text-[#756C7E]">
              Digital US dollars
            </p>
          </div>
        </div>

        <div className="mt-9 min-h-36.5 w-full rounded-[18px] bg-[#F6F3F8] px-5 pt-[19px] pb-4">
          <h4 className="text-[11px] font-semibold text-[#756C7E]">
            YOUR BALANCE
          </h4>

          <p className="mt-[14px] text-[29px] leading-[44px] font-bold text-[#522A68] max-[321px]:text-[24px]">
            {amount} USDC
          </p>

          <p className="mt-2.5 text-[13px] font-normal text-[#756C7E]">
            ${amount}
          </p>
        </div>

        {/* The four quick actions share the width, so they fit any phone */}
        <div className="mt-[26px] grid w-full grid-cols-4 gap-[11px]">
          {ACTIONS.map((label) => (
            <button
              key={label}
              type="button"
              onClick={actionHandlers[label]}
              className="flex h-20 w-full cursor-pointer flex-col items-center gap-4 rounded-2xl bg-[#F6F3F8] pt-[18px] text-center text-[#522A68]"
            >
              <span className="flex h-4 items-center justify-center">
                {icons[label]}
              </span>
              <span className="text-[11px] font-semibold text-[#522A68]">
                {label}
              </span>
            </button>
          ))}
        </div>

        <div className="mt-10 flex flex-col gap-5">
          <h2 className="text-[19px] font-semibold text-[#21162D]">
            About USD Coin
          </h2>

          {/* The line breaks match the design; on very small phones they are
              dropped so the text simply wraps. */}
          <p className="text-[13px] leading-[18px] font-normal text-[#756C7E]">
            USDC is designed to track the US dollar.{" "}
            <br className="max-[340px]:hidden" />
            It can be used for payments, transfers, and{" "}
            <br className="max-[340px]:hidden" />
            accessing apps on supported networks.
          </p>
        </div>

        <div className="mt-[34.5px] min-h-18 w-full rounded-2xl bg-[#F6F3F8] px-4 pt-[11px] pb-3">
          <div className="flex flex-col gap-[9.5px]">
            <h5 className="text-[13px] font-semibold text-[#522A68]">
              Stable doesn’t mean risk-free.
            </h5>
            <p className="text-[11px] font-normal text-[#756C7E]">
              USDC can lose its peg. Crypto isn’t a bank deposit.
            </p>
          </div>
        </div>
      </div>

      {/* ------------------------------ Desktop (900px and up) ------------------------------ */}
      <div className="hidden w-full max-w-[1208px] px-12 pt-9 pb-12 min-[900px]:block">
        <p className="text-[11px] leading-4 font-bold tracking-wide text-[#522A68] uppercase">
          ASSET DETAILS
        </p>

        <h1 className="mt-[26px] text-[30px] leading-10 font-bold text-[#21162D]">
          USD Coin
        </h1>

        <p className="mt-[26px] text-[14px] leading-5 text-[#756C7E]">
          Digital US dollars on Base.
        </p>

        {/* Balance on the left, "About" on the right from 1180px */}
        <div className="mt-6 grid gap-4 min-[1180px]:grid-cols-[minmax(0,1fr)_424px] min-[1180px]:items-start">
          <section
            className={`${cardCls} px-7 pt-[26px] pb-[26px] ${desktopCol}`}
          >
            <div className="flex items-start gap-4">
              <img src={usdc} alt="" className="size-11 shrink-0" />
              <h2 className="text-[18px] leading-[26px] font-semibold text-[#21162D]">
                USD Coin · USDC
              </h2>
            </div>

            <p className="mt-4 text-[11px] leading-4 text-[#756C7E]">
              YOUR BALANCE
            </p>

            <p className="mt-[27px] text-[40px] leading-10 font-bold text-[#522A68]">
              {amountComma} USDC
            </p>

            <p className="mt-[25px] text-[16px] leading-6 text-[#756C7E]">
              ${dollars}
            </p>

            <div className="mt-4 grid grid-cols-4 gap-4">
              {ACTIONS.map((label) => (
                <button
                  key={label}
                  type="button"
                  onClick={actionHandlers[label]}
                  className="flex h-12 min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#F6F3F8] text-[14px] font-semibold text-[#522A68]"
                >
                  <span className="flex h-3.5 items-center text-[12px] [&_img]:h-3.5 [&_img]:w-auto">
                    {icons[label]}
                  </span>
                  {label}
                </button>
              ))}
            </div>
          </section>

          <section
            className={`${cardCls} px-7 pt-[27px] pb-[25px] ${desktopCol}`}
          >
            <h2 className="text-[20px] leading-7 font-semibold text-[#21162D]">
              About USD Coin
            </h2>
            <p className="mt-4 text-[14px] leading-5 text-[#756C7E]">
              USDC is designed to track the US dollar. It can be used for
              payments, transfers, and accessing apps on supported networks.
            </p>
          </section>
        </div>

        <section
          className={`mt-6 rounded-2xl bg-[#F6F3F8] px-[29px] pt-[26px] pb-[27px] ${desktopCol}`}
        >
          <h2 className="text-[16px] leading-6 font-semibold text-[#522A68]">
            Stable doesn’t mean risk-free.
          </h2>
          <p className="mt-4 text-[14px] leading-5 text-[#756C7E]">
            USDC can lose its peg. Crypto isn’t a bank deposit.
          </p>
        </section>

        <button
          type="button"
          onClick={onBack}
          className="mt-6 flex h-12 cursor-pointer items-center gap-1 rounded-xl bg-[#F6F3F8] px-5 text-[14px] font-semibold text-[#522A68]"
        >
          <GoArrowLeft aria-hidden="true" />
          Back to wallet
        </button>
      </div>
    </>
  );
};

export default Usdc;
