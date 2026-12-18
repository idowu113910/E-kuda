import { useEffect, useState } from "react";
import { GoArrowRight, GoArrowUpRight } from "react-icons/go";
import { GrCheckmark } from "react-icons/gr";
import { VscArrowSwap } from "react-icons/vsc";

// The two cards under "Build your confidence"
const TOPICS = [
  {
    id: "scams",
    icon: GrCheckmark,
    title: "Spot scams before they start",
    detail: "Your wallet safety checklist",
  },
  {
    id: "networks",
    icon: VscArrowSwap,
    title: "Get to know networks",
    detail: "Why choosing Base matters",
  },
];

// How long the wireframe stays on screen (milliseconds)
const WIREFRAME_MS = 1200;

// Lives outside the component, so it resets on a browser refresh but not when
// you move between pages. That way the wireframe shows on refresh only.
let wireframeShown = false;

/* ------------------------------- Wireframe ------------------------------- */

const Bar = ({ className = "" }: { className?: string }) => (
  <div className={`rounded-[3px] bg-[#D9D9D9] ${className}`} />
);

const Box = ({ className = "" }: { className?: string }) => (
  <div className={`rounded-2xl bg-[#F0F0F0] ${className}`} />
);

// Loading placeholder. It uses the same sizes and spacing as the real screen,
// so nothing jumps when the screen appears.
const ExploreWireframe = () => (
  <div
    role="status"
    aria-busy="true"
    className="animate-pulse motion-reduce:animate-none"
  >
    <span className="sr-only">Loading</span>

    {/* ------------------------- Mobile + tablet ------------------------- */}
    <div className="mx-auto w-full max-w-[520px] p-6 max-[320px]:px-4 min-[900px]:hidden">
      <div className="flex h-[30px] items-center">
        <Bar className="h-5 w-20" />
      </div>

      <div className="mt-12 flex flex-col gap-1">
        <div className="flex h-[34px] items-center">
          <Bar className="h-6 w-[80%]" />
        </div>
        <div className="flex h-[19.5px] items-center">
          <Bar className="h-[7px] w-[55%]" />
        </div>
      </div>

      <Box className="mt-10 h-48 w-full rounded-[22px]" />

      <div className="mt-10 flex h-7 items-center">
        <Bar className="h-5 w-[60%]" />
      </div>

      <div className="mt-6 flex flex-col gap-6">
        <Box className="h-21 w-full" />
        <Box className="h-21 w-full" />
      </div>
    </div>

    {/* ---------------------------- Desktop ---------------------------- */}
    <div className="hidden w-full max-w-[1208px] px-12 pt-9 pb-12 min-[900px]:block">
      <div className="flex h-[16.5px] items-center">
        <Bar className="h-[6px] w-20" />
      </div>

      <div className="mt-[26px] flex h-10 items-center">
        <Bar className="h-8 w-[min(354px,70%)]" />
      </div>

      <div className="mt-[26px] flex h-5 items-center">
        <Bar className="h-[7px] w-[min(199px,60%)]" />
      </div>

      <Box className="mt-6 h-[292px] w-full rounded-3xl" />

      <div className="mt-[25px] flex h-7 items-center">
        <Bar className="h-5 w-[min(221px,60%)]" />
      </div>

      <div className="mt-[25px] grid gap-4 min-[1024px]:grid-cols-2">
        <Box className="h-[186px] w-full" />
        <Box className="h-[186px] w-full" />
      </div>
    </div>
  </div>
);

/* -------------------------------- Explore -------------------------------- */

const Explore = () => {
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

  if (loading) return <ExploreWireframe />;

  return (
    <>
      {/* ------------------------ Mobile + tablet (below 900px) ------------------------ */}
      <div className="mx-auto w-full max-w-[520px] p-6 max-[320px]:px-4 min-[900px]:hidden">
        <h1 className="text-[20px] font-extrabold text-[#21162D]">Explore</h1>

        <div className="mt-12 flex flex-col gap-1">
          <h2 className="text-[23px] font-medium text-[#21162D] max-[320px]:text-[20px]">
            Make web3 feel familiar.
          </h2>
          <p className="text-[13px] font-normal text-[#756C7E]">
            Less jargon. More confidence.
          </p>
        </div>

        {/* The guide */}
        <div className="mt-10 min-h-48 w-full rounded-[22px] bg-[#522A68] p-4">
          <div className="flex flex-col gap-4">
            <h2 className="text-[11px] font-semibold text-white">
              THE EVERYDAY GUIDE · 2 MIN
            </h2>

            <h3 className="text-[27px] leading-[1.2] font-bold text-white max-[320px]:text-[22px]">
              Digital dollars.
              <br />
              Real possibilities.
            </h3>

            <button
              type="button"
              // TODO: point this at your guide
              className="flex w-fit cursor-pointer items-center gap-1.5 text-[13px] font-semibold text-white"
            >
              Learn how USDC works
              <GoArrowUpRight aria-hidden="true" />
            </button>
          </div>
        </div>

        <h2 className="mt-10 text-[19px] font-semibold text-[#21162D]">
          Build your confidence
        </h2>

        <div className="mt-6 flex flex-col gap-6">
          {TOPICS.map((topic) => (
            <button
              key={topic.id}
              type="button"
              // TODO: point this at the page for this topic
              className="min-h-21 w-full cursor-pointer rounded-2xl bg-[#F6F3F8] p-4 text-left"
            >
              <div className="flex items-center gap-6">
                <span className="flex w-6 shrink-0 justify-center text-[20px] text-[#522A68]">
                  <topic.icon aria-hidden="true" />
                </span>

                <div className="flex min-w-0 flex-col gap-3">
                  <h4 className="text-[15px] font-semibold text-[#21162D]">
                    {topic.title}
                  </h4>
                  <p className="flex items-center gap-1.5 text-[12px] font-normal text-[#756C7E]">
                    {topic.detail}
                    <GoArrowUpRight aria-hidden="true" className="shrink-0" />
                  </p>
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* ------------------------------ Desktop (900px and up) ------------------------------ */}
      <div className="hidden w-full max-w-[1208px] px-12 pt-9 pb-12 min-[900px]:block">
        <p className="text-[11px] font-bold tracking-wide text-[#522A68] uppercase">
          EXPLORE
        </p>

        <h1 className="mt-[26px] text-[32px] leading-10 font-bold text-[#21162D]">
          Make web3 feel familiar.
        </h1>

        <p className="mt-[26px] text-[14px] leading-5 text-[#756C7E]">
          Less jargon. More confidence.
        </p>

        {/* The guide */}
        <section className="mt-6 w-full rounded-3xl bg-[#522A68] px-7 py-10">
          <p className="text-[11px] leading-4 font-semibold uppercase text-white">
            THE EVERYDAY GUIDE · 2 MIN
          </p>

          <h2 className="mt-[17px] text-[40px] leading-[58px] font-bold text-white">
            Digital dollars.
            <br />
            Real possibilities.
          </h2>

          <div className="mt-3.5 flex flex-col gap-6 min-[1024px]:flex-row min-[1024px]:items-start min-[1024px]:justify-between">
            <p className="text-[16px] leading-6 text-white">
              Learn how USDC works.
            </p>

            <button
              type="button"
              // TODO: point this at your guide
              className="flex h-12 w-fit shrink-0 cursor-pointer items-center gap-2 rounded-xl bg-white px-5 text-[14px] font-semibold text-[#522A68]"
            >
              Learn how USDC works
              <GoArrowUpRight aria-hidden="true" />
            </button>
          </div>
        </section>

        <h2 className="mt-[25px] text-[20px] leading-7 font-semibold text-[#21162D]">
          Build your confidence
        </h2>

        {/* One column on smaller desktops, two columns from 1024px */}
        <div className="mt-[25px] grid gap-4 min-[1024px]:grid-cols-2">
          {TOPICS.map((topic) => (
            <section
              key={topic.id}
              className="rounded-2xl border border-[#EDE9F1] bg-white p-7"
            >
              <h3 className="text-[24px] leading-8 font-semibold text-[#522A68]">
                {topic.title}
              </h3>

              <p className="mt-4 flex items-center gap-2 text-[14px] leading-5 text-[#756C7E]">
                {topic.detail}
                <GoArrowUpRight aria-hidden="true" className="shrink-0" />
              </p>

              <button
                type="button"
                // TODO: point this at the page for this topic
                className="mt-4 flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#F6F3F8] text-[14px] font-semibold text-[#522A68]"
              >
                Explore
                <GoArrowRight aria-hidden="true" />
              </button>
            </section>
          ))}
        </div>
      </div>
    </>
  );
};

export default Explore;
