import { useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { FiCheck, FiCopy } from "react-icons/fi";
import { GoArrowLeft } from "react-icons/go";
import back from "../assets/back.svg";
import usdc from "../assets/USDC.svg";

type ReceiveProps = {
  onBack: () => void; // back to Home
  onDone?: () => void; // the Done buttons (Home gives them the 180ms dissolve)
  address?: string; // the person's own wallet address. If left out, the demo address shows.
};

// The demo wallet address, shown until Home passes in the person's real one.
// It is a correctly formed Ethereum / Base address: 0x and 40 hex characters,
// with the upper and lower case letters of the EIP-55 checksum (the mixed case
// wallets use to catch typos), so wallets accept it when the QR code is scanned.
const ADDRESS = "0x93bc8105a4E7f2d8b460A2c16d90e3F5876C4A12";
// On mobile the address breaks onto a second line after this many characters
const ADDRESS_BREAK = 26;

// How long "Copied" stays on screen after copying (milliseconds)
const COPIED_MS = 2000;

// Shared look of the cards on desktop (same as the cards in Home.tsx)
const cardCls = "rounded-2xl border border-[#EDE9F1] bg-white p-7";

// The desktop layout, the same as the other screens on the Home page. Content
// sits against the left edge. The left card is always 648px wide; the right
// column sits beside it from 1400px, and below that the cards stack
// (left-aligned, 648px).
const twoColGrid =
  "grid gap-6 min-[1400px]:grid-cols-[648px_minmax(0,1fr)] min-[1400px]:items-start";
const leftCell = "w-full max-w-[648px]";
const leftCardCls = `${cardCls} ${leftCell}`;
const rightColCls =
  "flex w-full max-w-[648px] flex-col gap-5 min-[1400px]:max-w-none";

/* --------------------------------- Copying -------------------------------- */

// Copies text to the clipboard. Returns true if it worked. The modern way needs
// a secure page (https or localhost); the second way is for anywhere else.
const copyText = async (text: string): Promise<boolean> => {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // blocked or denied: try the older way below
  }

  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
};

// The copy icon. Tapping it copies the address, the icon turns into a tick and
// "Copied" shows for a moment. It sits in the heading row of the address card
// (the negative margins keep the row exactly as tall as the heading, so the
// card's size doesn't change).
const CopyButton = ({ text }: { text: string }) => {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Clear the timer if the screen is left
  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const handleCopy = async () => {
    const ok = await copyText(text);
    setState(ok ? "copied" : "failed");

    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), COPIED_MS);
  };

  return (
    <span className="flex items-center">
      {/* Read out by screen readers when it changes */}
      <span
        role="status"
        className={`text-[11px] leading-4 font-semibold ${
          state === "failed" ? "mr-1 text-[#E5484D]" : "text-[#522A68]"
        } ${state === "copied" ? "mr-1" : ""}`}
      >
        {state === "copied"
          ? "Copied"
          : state === "failed"
            ? "Couldn't copy"
            : ""}
      </span>

      <button
        type="button"
        onClick={handleCopy}
        aria-label="Copy address"
        className="-my-2 -mr-2 flex size-8 cursor-pointer items-center justify-center rounded-lg text-[#522A68] outline-none hover:bg-[#EDE5F2] focus-visible:ring-2 focus-visible:ring-[#522A68]/40"
      >
        {state === "copied" ? (
          <FiCheck size={16} aria-hidden="true" />
        ) : (
          <FiCopy size={16} aria-hidden="true" />
        )}
      </button>
    </span>
  );
};

// The QR code of the address. It is a real one: any wallet or camera app can
// scan it. It holds just the address, which every wallet app understands. The
// white tile around it is the blank border (the "quiet zone") a scanner needs,
// and the USDC logo in the middle is allowed for by the "Q" error correction.
const QR_SIZE = 144;
const QrCode = ({ value }: { value: string }) => (
  <div className="rounded-xl bg-white p-4">
    <QRCodeSVG
      value={value}
      size={QR_SIZE}
      level="Q"
      marginSize={0}
      bgColor="#FFFFFF"
      fgColor="#21162D"
      title="QR code of your Base wallet address"
      imageSettings={{ src: usdc, width: 34, height: 34, excavate: true }}
    />
  </div>
);

/* -------------------------------- Wireframe -------------------------------- */

const Bar = ({ className = "" }: { className?: string }) => (
  <div className={`rounded-[3px] bg-[#D9D9D9] ${className}`} />
);

const Box = ({ className = "" }: { className?: string }) => (
  <div className={`rounded-2xl bg-[#F0F0F0] ${className}`} />
);

// Loading placeholder for the Receive screen. Home shows it first (once per
// browser refresh), using the same sizes and spacing as the real screen so
// nothing jumps when the real screen appears.
export const ReceiveWireframe = () => (
  <div
    role="status"
    aria-busy="true"
    className="animate-pulse motion-reduce:animate-none"
  >
    <span className="sr-only">Loading</span>

    {/* ------------------------ Mobile + tablet (below 900px) ------------------------ */}
    <div className="mx-auto w-full max-w-[520px] p-6 max-[321px]:px-4 min-[900px]:hidden">
      <div className="flex items-center gap-3">
        <Box className="size-[38px] rounded-xl" />
        <Bar className="h-[17px] w-32" />
      </div>

      <div className="mt-[42px] flex flex-col gap-[11px]">
        <div className="flex h-[42px] items-center max-[321px]:h-9">
          <Bar className="h-7 w-[min(315px,92%)]" />
        </div>
        <div className="flex h-[19.5px] items-center">
          <Bar className="h-[9px] w-[min(243px,80%)]" />
        </div>
      </div>

      <div className="mt-[41px] flex flex-col items-center justify-center gap-[21px]">
        <div className="size-26 rounded-full bg-[#F0F0F0]" />
        <div className="flex h-[31.5px] items-center">
          <Bar className="h-5 w-44" />
        </div>
      </div>

      <Box className="mt-9 h-[292.5px] w-full" />
      <Box className="mt-[25px] h-[104px] w-full" />
      <Bar className="mt-[63px] h-13.5 w-full rounded-[14px]" />
    </div>

    {/* ------------------------------ Desktop (900px and up) ------------------------------ */}
    <div className="hidden w-full max-w-[1208px] px-12 pt-9 pb-12 min-[900px]:block">
      <Box className="h-[52px] w-[155px] rounded-xl" />

      <div className="mt-[26px] flex h-10 items-center">
        <Bar className="h-7 w-[min(337px,70%)]" />
      </div>

      <div className={`mt-[26px] ${twoColGrid}`}>
        <Box className={`h-[515px] ${leftCell}`} />
        <div className={rightColCls}>
          <Box className="h-[142.5px] w-full min-[1400px]:h-[161.5px]" />
          <Box className="h-[116px] w-full" />
        </div>
      </div>
    </div>
  </div>
);

// The Receive screen. Home shows it (same page, same route) when the Receive
// button is tapped, and passes in what it needs.
const Receive = ({ onBack, onDone, address = ADDRESS }: ReceiveProps) => {
  // Done goes back to Home like Back does, with its own animation
  const handleDone = onDone ?? onBack;

  return (
    <>
      {/* ------------------------ Mobile + tablet (below 900px) ------------------------ */}
      <div className="mx-auto w-full max-w-[520px] p-6 max-[321px]:px-4 min-[900px]:hidden">
        <button
          type="button"
          onClick={onBack}
          className="flex cursor-pointer items-center gap-3"
        >
          <img src={back} alt="" />

          <h2 className="text-[17px] font-semibold text-[#21162D]">
            Receive crypto
          </h2>
        </button>

        <div className="mt-[42px] flex flex-col gap-[11px]">
          <h1 className="text-[28px] font-bold text-[#21162D] max-[321px]:text-[24px]">
            Your wallet, worldwide.
          </h1>
          <p className="text-[13px] font-normal text-[#756C7E]">
            Receive USD Coin on the Base network.
          </p>
        </div>

        <div className="mt-[41px] flex flex-col items-center justify-center gap-[21px]">
          <img src={usdc} alt="" className="size-26" />

          <h3 className="text-[21px] font-semibold text-[#21162D]">
            USD Coin · USDC
          </h3>
        </div>

        <div className="mt-9 min-h-[128px] w-full rounded-2xl bg-[#F6F3F8] p-4">
          <div className="flex flex-col gap-[14px]">
            {/* The QR code */}
            <div className="flex justify-center">
              <QrCode value={address} />
            </div>

            {/* The heading and the copy icon */}
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-[11px] font-semibold text-[#756C7E]">
                YOUR BASE ADDRESS
              </h4>

              <CopyButton text={address} />
            </div>

            <p className="text-[14px] leading-5 font-medium break-all text-[#522A68]">
              <span className="block">{address.slice(0, ADDRESS_BREAK)}</span>
              <span className="block">{address.slice(ADDRESS_BREAK)}</span>
            </p>
          </div>
        </div>

        <div className="mt-[25px] w-full rounded-2xl bg-[#F6F3F8] p-4 pt-[15px] pb-2">
          <div className="flex flex-col gap-[9px]">
            <h4 className="text-[14px] font-semibold text-[#522A68]">
              Only USDC on Base
            </h4>

            <div className="max-w-[280px] text-[12px] leading-[17px] font-normal text-[#756C7E]">
              <p>
                Sending another asset or using a different network may result in
                a permanent loss.
              </p>
              <p>Demo address — do not send real funds.</p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleDone}
          className="mt-[63px] h-13.5 w-full cursor-pointer rounded-[14px] bg-[#522A68] text-[15px] font-semibold text-white"
        >
          Done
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

        <h1 className="mt-[26px] text-[30px] leading-10 font-bold text-[#21162D]">
          Your wallet, worldwide.
        </h1>

        {/* The left card is always 648px wide. The right column sits beside it
            from 1400px; below that the cards stack. */}
        <div className={`mt-[26px] ${twoColGrid}`}>
          <section className={leftCardCls}>
            <p className="text-[14px] leading-5 text-[#756C7E]">
              Receive USD Coin on the Base network.
            </p>

            <div className="mt-5 flex items-center gap-5">
              <img src={usdc} alt="" className="size-14" />
              <h2 className="text-[19px] leading-7 font-semibold text-[#21162D]">
                USD Coin · USDC
              </h2>
            </div>

            <div className="mt-5 flex items-center gap-6 rounded-2xl bg-[#F6F3F8] p-7">
              {/* The QR code */}
              <div className="shrink-0">
                <QrCode value={address} />
              </div>

              <div className="min-w-0 flex-1">
                {/* The heading and the copy icon */}
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[11px] leading-4 font-semibold text-[#756C7E]">
                    YOUR BASE ADDRESS
                  </h3>

                  <CopyButton text={address} />
                </div>

                <p className="mt-3 text-[19.2px] leading-7 font-medium break-all text-[#522A68]">
                  {address}
                </p>
              </div>
            </div>

            <p className="mt-[21px] text-[12px] leading-4 text-[#756C7E]">
              Demo address — do not send real funds.
            </p>

            <button
              type="button"
              onClick={handleDone}
              className="mt-5 h-[52px] w-full cursor-pointer rounded-xl bg-[#522A68] text-[14px] font-semibold text-white"
            >
              Done
            </button>
          </section>

          <div className={rightColCls}>
            <section className="rounded-2xl bg-[#F6F3F8] p-7 pb-[27px]">
              <h2 className="text-[15px] leading-[22px] font-semibold text-[#522A68]">
                Only USDC on Base
              </h2>
              <p className="mt-2 text-[13px] leading-[19px] text-[#756C7E]">
                Sending another asset or using a different network may result in
                a permanent loss.
              </p>
              <p className="mt-[19px] text-[13px] leading-[19.5px] text-[#756C7E]">
                Demo address — do not send real funds.
              </p>
            </section>

            <section className={`${cardCls} pb-[29px]`}>
              <div className="flex flex-col gap-[21px]">
                <div className="flex justify-between gap-4">
                  <p className="text-[13px] leading-[18px] text-[#756C7E]">
                    Asset
                  </p>
                  <p className="text-right text-[13px] leading-[18px] font-medium text-[#21162D]">
                    USD Coin · USDC
                  </p>
                </div>
                <div className="flex justify-between gap-4">
                  <p className="text-[13px] leading-[18px] text-[#756C7E]">
                    Network
                  </p>
                  <p className="text-right text-[13px] leading-[18px] font-medium text-[#21162D]">
                    Base
                  </p>
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>
    </>
  );
};

export default Receive;
