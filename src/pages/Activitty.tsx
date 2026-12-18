import { useEffect, useState } from "react";
import { RxArrowBottomLeft } from "react-icons/rx";
import swap from "../assets/swap2.svg";

// The transactions in the list (demo data), newest first. `kind` picks the icon.
const TRANSACTIONS = [
  {
    id: "usdc-eth",
    kind: "swap",
    title: "USDC → ETH",
    detail: "Base · Just now",
    status: "Completed",
    amount: "+0.05 ETH",
  },
  {
    id: "received-usdc",
    kind: "receive",
    title: "Received USDC",
    detail: "Base · Yesterday",
    status: "Completed",
    amount: "+1,250 USDC",
  },
] as const;

// The icon of a transaction. Mobile and desktop pass different sizes.
const TxIcon = ({
  kind,
  swapCls,
  receiveCls,
}: {
  kind: "swap" | "receive";
  swapCls: string;
  receiveCls: string;
}) =>
  kind === "swap" ? (
    <img src={swap} alt="" className={`max-w-none shrink-0 ${swapCls}`} />
  ) : (
    <RxArrowBottomLeft
      aria-hidden="true"
      className={`shrink-0 text-[#522A68] ${receiveCls}`}
    />
  );

// How long the wireframe stays on screen (milliseconds)
const WIREFRAME_MS = 1200;

// Lives outside the component, so it resets on a browser refresh but not when
// you move between pages. That way the wireframe shows on refresh only.
let wireframeShown = false;

// The green used for the status and the amount on desktop
const greenText = "text-[#2E7A55]";

// The columns of the desktop table: transaction, status, amount. The status
// column starts at the position in the design; on narrower desktops the
// columns get slimmer so the transaction column keeps its room.
const tableCols =
  "grid grid-cols-[minmax(0,1fr)_120px_130px] items-center gap-x-4 min-[1180px]:grid-cols-[minmax(0,1fr)_200px_156px]";

/* ------------------------------- Wireframe ------------------------------- */

const Bar = ({ className = "" }: { className?: string }) => (
  <div className={`rounded-[3px] bg-[#D9D9D9] ${className}`} />
);

const Box = ({ className = "" }: { className?: string }) => (
  <div className={`rounded-2xl bg-[#F0F0F0] ${className}`} />
);

// Loading placeholder. It uses the same sizes and spacing as the real screen,
// so nothing jumps when the screen appears.
const ActivityWireframe = () => (
  <div
    role="status"
    aria-busy="true"
    className="animate-pulse motion-reduce:animate-none"
  >
    <span className="sr-only">Loading</span>

    {/* ------------------------- Mobile + tablet ------------------------- */}
    <div className="mx-auto w-full max-w-[520px] p-6 max-[321px]:px-4 min-[900px]:hidden">
      <div className="flex h-[30px] items-center">
        <Bar className="h-5 w-24" />
      </div>

      <div className="mt-16 flex flex-col gap-1">
        <div className="flex h-[34px] items-center max-[321px]:h-[30px]">
          <Bar className="h-6 w-[75%]" />
        </div>
        <div className="flex h-[19.5px] items-center">
          <Bar className="h-[7px] w-[80%]" />
        </div>
      </div>

      <Bar className="mt-8 h-9 w-24.75 rounded-[18px]" />

      <div className="mt-8 flex h-[16.5px] items-center">
        <Bar className="h-[6px] w-28" />
      </div>

      <div className="mt-8 flex flex-col gap-3.5">
        <Box className="h-[78px] w-full rounded-[14px]" />
        <Box className="h-[78px] w-full rounded-[14px]" />
      </div>
    </div>

    {/* ---------------------------- Desktop ---------------------------- */}
    <div className="hidden w-full max-w-[1208px] px-12 pt-9 pb-12 min-[900px]:block">
      <div className="flex h-[16.5px] items-center">
        <Bar className="h-[6px] w-28" />
      </div>

      <div className="mt-[26px] flex h-10 items-center">
        <Bar className="h-8 w-[min(334px,70%)]" />
      </div>

      <div className="mt-[26px] flex h-5 items-center">
        <Bar className="h-[7px] w-[min(307px,60%)]" />
      </div>

      <Box className="mt-6 h-12 w-28 rounded-xl" />

      <Box className="mt-6 h-[162px] w-full" />

      <div className="mt-[25px] flex h-[18px] items-center">
        <Bar className="h-[6px] w-48" />
      </div>
    </div>
  </div>
);

/* -------------------------------- Activity -------------------------------- */

const Activity = () => {
  const [loading, setLoading] = useState(!wireframeShown);

  // Hides the wireframe after a moment
  useEffect(() => {
    if (!loading) return;
    const timer = setTimeout(() => {
      wireframeShown = true;
      setLoading(false);
    }, WIREFRAME_MS);
    return () => clearTimeout(timer);
  }, [loading]);

  if (loading) return <ActivityWireframe />;

  return (
    <>
      {/* ------------------------ Mobile + tablet (below 900px) ------------------------ */}
      <div className="mx-auto w-full max-w-[520px] p-6 max-[321px]:px-4 min-[900px]:hidden">
        <h1 className="text-[20px] font-extrabold text-[#21162D]">Activity</h1>

        <div className="mt-16 flex flex-col gap-1">
          <h2 className="text-[23px] font-medium text-[#21162D] max-[321px]:text-[20px]">
            Your money, in motion.
          </h2>
          <p className="text-[13px] font-normal text-[#756C7E]">
            Your latest demo transactions, all in one place.
          </p>
        </div>

        <button
          type="button"
          className="mt-8 h-9 w-24.75 cursor-pointer rounded-[18px] bg-[#522A68] text-[12px] font-semibold text-white"
        >
          All activity
        </button>

        <h5 className="mt-8 text-[11px] font-semibold text-[#756C7E]">
          WALLET HISTORY
        </h5>

        <div className="mt-8 flex flex-col gap-3.5">
          {TRANSACTIONS.map((tx) => (
            <div
              key={tx.id}
              className="relative min-h-[78px] w-full rounded-[14px] bg-[#F6F3F8] px-4 pt-[13px] pb-3"
            >
              {/* The icon is centred on the card, whatever its height */}
              <span className="absolute top-1/2 left-4 flex w-[19px] -translate-y-1/2 justify-center">
                <TxIcon
                  kind={tx.kind}
                  swapCls="size-[21px]"
                  receiveCls="size-[19px]"
                />
              </span>

              <div className="flex justify-between gap-3">
                <div className="flex min-w-0 flex-col gap-[9px] pl-[38px]">
                  <h5 className="truncate text-[14px] leading-[21px] font-semibold text-[#21162D]">
                    {tx.title}
                  </h5>
                  <p className="truncate text-[11px] leading-[16.5px] font-normal text-[#756C7E]">
                    {tx.detail}
                  </p>
                </div>

                <p className="shrink-0 text-[12px] leading-[21px] font-semibold whitespace-nowrap text-[#522A68]">
                  {tx.amount}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ------------------------------ Desktop (900px and up) ------------------------------ */}
      <div className="hidden w-full max-w-[1208px] px-12 pt-9 pb-12 min-[900px]:block">
        <p className="text-[11px] font-bold tracking-wide text-[#522A68] uppercase">
          WALLET HISTORY
        </p>

        <h1 className="mt-[26px] text-[32px] leading-10 font-bold text-[#21162D]">
          Your money, in motion.
        </h1>

        <p className="mt-[26px] text-[14px] leading-5 text-[#756C7E]">
          Your latest demo transactions, all in one place.
        </p>

        <button
          type="button"
          className="mt-6 flex h-12 cursor-pointer items-center rounded-xl bg-[#F6F3F8] px-5 text-[14px] font-semibold text-[#522A68]"
        >
          All activity
        </button>

        {/* The table */}
        <section
          role="table"
          aria-label="Wallet history"
          className="mt-6 w-full rounded-2xl border border-[#EDE9F1] bg-white p-7 pb-11"
        >
          <div role="row" className={`${tableCols} pl-14`}>
            <p
              role="columnheader"
              className="text-[13px] leading-[18px] text-[#756C7E]"
            >
              Transaction
            </p>
            <p
              role="columnheader"
              className="text-[13px] leading-[18px] text-[#756C7E]"
            >
              Status
            </p>
            <p
              role="columnheader"
              className="text-right text-[13px] leading-[18px] text-[#756C7E]"
            >
              Amount
            </p>
          </div>

          {TRANSACTIONS.map((tx) => (
            <div
              key={tx.id}
              role="row"
              className={`${tableCols} mt-8 first:mt-8`}
            >
              <div role="cell" className="flex min-w-0 items-center gap-4">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#F6F3F8]">
                  <TxIcon
                    kind={tx.kind}
                    swapCls="size-[18px]"
                    receiveCls="size-4"
                  />
                </span>

                <div className="min-w-0">
                  <p className="truncate text-[14px] leading-5 font-semibold text-[#21162D]">
                    {tx.title}
                  </p>
                  <p className="mt-0.5 truncate text-[12px] leading-4 text-[#756C7E]">
                    {tx.detail}
                  </p>
                </div>
              </div>

              <p role="cell" className={`text-[12px] ${greenText}`}>
                {tx.status}
              </p>

              <p
                role="cell"
                className={`text-right text-[14px] font-semibold whitespace-nowrap ${greenText}`}
              >
                {tx.amount}
              </p>
            </div>
          ))}
        </section>
        <p className="mt-[25px] text-[12px] leading-[18px] text-[#756C7E]">
          Demo transactions · Base network
        </p>
      </div>
    </>
  );
};

export default Activity;
