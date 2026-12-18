import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import kuda from "../assets/kuda2.svg";
import receit from "../assets/Receipt.svg";
import { GoArrowUpRight, GoArrowRight } from "react-icons/go";

// How long the wireframe stays on screen (milliseconds)
const WIREFRAME_MS = 1200;

// Lives outside the component, so it resets on a browser refresh but not when
// you move between pages. That way the wireframe shows on refresh only.
let wireframeShown = false;

// Steps shown on the desktop version
const STEPS = [
  { title: "Save in digital dollars", text: "USD Coin on the Base network." },
  { title: "Send across borders", text: "Your world. Your money." },
  {
    title: "Explore with confidence",
    text: "A little security goes a long way.",
  },
];

/* ------------------------- Wireframe · 01 · Welcome ------------------------ */

const Bar = ({ className = "" }: { className?: string }) => (
  <div className={`rounded-[3px] bg-[#DCDCDC] ${className}`} />
);

// Mobile + tablet wireframe (hidden on desktop)
const Wireframe = () => (
  <main
    role="status"
    aria-busy="true"
    className="mx-auto flex min-h-dvh w-full max-w-[430px] animate-pulse flex-col bg-white px-6 pt-6 pb-8 motion-reduce:animate-none md:max-w-[520px] min-[900px]:hidden"
  >
    <span className="sr-only">Loading</span>

    {/* Logo and tagline */}
    <header>
      <Bar className="h-7 w-[108px]" />
      <Bar className="mt-3 h-[6px] w-[72px]" />
    </header>

    {/* Card */}
    <section className="mx-auto mt-6 aspect-[354/330] w-full max-w-[354px] rounded-[20px] bg-[#EFEFEF] p-6 md:max-w-[440px]">
      <Bar className="h-[5px] w-20" />
      <Bar className="mt-9 h-3 w-[140px]" />
      <Bar className="mt-3 h-[6px] w-[110px]" />
      <Bar className="mt-8 h-[42px] w-[150px] rounded-[10px]" />
    </section>

    {/* Headline and description */}
    <section className="mt-8">
      <Bar className="h-4 w-[92%]" />
      <Bar className="mt-3 h-4 w-[80%]" />
      <Bar className="mt-5 h-[6px] w-full" />
      <Bar className="mt-2 h-[6px] w-[65%]" />
    </section>

    {/* Button and sign-in line */}
    <div className="mt-auto pt-8">
      <Bar className="h-[54px] w-full rounded-[14px]" />
      <Bar className="mx-auto mt-5 h-[6px] w-[60%]" />
      <Bar className="mx-auto mt-3 h-1 w-[30%]" />
    </div>
  </main>
);

// Desktop wireframe (hidden below lg)
const DesktopWireframe = () => (
  <div
    role="status"
    aria-busy="true"
    className="hidden min-h-dvh animate-pulse bg-[#FAF9FC] motion-reduce:animate-none min-[900px]:flex"
  >
    <span className="sr-only">Loading</span>

    <aside className="w-[39%] shrink-0 bg-[#EFEFEF] px-12 py-12">
      <Bar className="h-7 w-[108px]" />
      <Bar className="mt-12 h-[6px] w-[120px]" />
      <Bar className="mt-8 h-9 w-[80%]" />
      <Bar className="mt-4 h-9 w-[70%]" />
      <Bar className="mt-4 h-9 w-[90%]" />
      <Bar className="mt-8 h-[6px] w-[60%]" />
      <Bar className="mt-2 h-[6px] w-[50%]" />
      <Bar className="mt-10 h-[210px] w-full max-w-[410px] rounded-[24px]" />
    </aside>

    <div className="flex flex-1 flex-col">
      <div className="flex h-[66px] items-center justify-between bg-white px-8 xl:px-11">
        <Bar className="h-[6px] w-24" />
        <Bar className="h-[6px] w-40" />
      </div>
      <div className="mx-auto w-full max-w-[621px] px-8 pt-16">
        <Bar className="h-[6px] w-28" />
        <Bar className="mt-8 h-6 w-[55%]" />
        <Bar className="mt-3 h-6 w-[45%]" />
        <Bar className="mt-6 h-[6px] w-[50%]" />
        <Bar className="mt-8 h-20 w-full rounded-2xl" />
        <Bar className="mt-4 h-20 w-full rounded-2xl" />
        <Bar className="mt-4 h-20 w-full rounded-2xl" />
        <Bar className="mt-6 h-12 w-full rounded-xl" />
      </div>
    </div>
  </div>
);

/* -------------------------------- Welcome -------------------------------- */

const OnBoarding = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(!wireframeShown);

  const goSignUp = () => navigate("/signup");
  // The "Sign In" buttons (mobile and desktop) open the sign-in page
  const goSignIn = () => navigate("/signin");

  // Hides the wireframe after a moment
  useEffect(() => {
    if (!loading) return;
    const timer = setTimeout(() => {
      wireframeShown = true;
      setLoading(false);
    }, WIREFRAME_MS);
    return () => clearTimeout(timer);
  }, [loading]);

  if (loading) {
    return (
      <>
        <Wireframe />
        <DesktopWireframe />
      </>
    );
  }

  return (
    <>
      {/* ------------------------ Mobile + tablet (below lg) ------------------------ */}
      <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col px-6 pt-6 pb-8 max-[320px]:px-4 md:max-w-[520px] min-[900px]:hidden">
        {/* Header: logo and tagline */}
        <header>
          <img src={kuda} alt="Kuda" className="mt-4" />

          <h2 className="mt-10 text-[11px] font-bold tracking-wide text-[#522A68]">
            WEB3, MADE EVERYDAY
          </h2>
        </header>

        {/* The purple receipt card */}
        <section className="relative mt-6 w-full max-w-[354px] md:max-w-[440px]">
          <img
            src={receit}
            alt=""
            className="block w-full select-none"
            draggable={false}
          />

          {/* Everything below sits inside the card */}
          <div className="absolute inset-0 flex flex-col px-6 pt-6 pb-[60px] text-white max-[320px]:px-4 max-[320px]:pt-4 max-[320px]:pb-10">
            <p className="text-[11px] font-medium uppercase">
              YOUR WORLD. YOUR MONEY.
            </p>

            <p className="mt-9 text-[43px] font-bold leading-none max-[320px]:mt-5 max-[320px]:text-[30px]">
              $1,250.00
            </p>

            <p className="mt-4 text-[14px] font-normal text-white/85 max-[320px]:mt-2 max-[320px]:text-[12px]">
              USD Coin · Base network
            </p>

            {/* Green pill, pushed to the bottom of the card, above the scalloped edge */}
            <div className="mt-auto flex h-[42px] w-fit items-center gap-1.5 rounded-[14px] bg-[#47D68A] px-5 text-black max-[320px]:h-9 max-[320px]:px-3">
              <span className="text-[15px] font-bold">Lagos</span>
              <GoArrowUpRight aria-hidden="true" className="size-3.5" />
              <span className="ml-0.5 text-[14px] font-normal">Everywhere</span>
            </div>
          </div>
        </section>

        {/* Headline and short description */}
        <section className="mt-8">
          <h1 className="text-[31px] font-bold leading-tight text-[#21162D] max-[320px]:text-[24px]">
            The money and web3 app for Africans.
          </h1>

          <p className="mt-3 text-[13px] font-normal text-[#756C7E]">
            Save in digital dollars. Send across borders. Explore web3, with
            confidence.
          </p>
        </section>

        {/* Button and sign-in line, pushed to the bottom of the screen */}
        <div className="mt-auto pt-8">
          <button
            type="button"
            onClick={goSignUp}
            className="h-[54px] w-full cursor-pointer rounded-[14px] bg-[#522A68] text-[15px] font-semibold text-white"
          >
            Open An Account
          </button>

          <p className="mt-5 text-center text-[13px] font-semibold text-[#522A68]">
            Already have an account?{" "}
            <button
              type="button"
              onClick={goSignIn}
              className="cursor-pointer font-semibold underline"
            >
              Sign In
            </button>
          </p>
        </div>
      </main>

      {/* ------------------------------ Desktop (lg and up) ------------------------------ */}
      <div className="hidden min-h-dvh bg-[#FAF9FC] min-[900px]:flex">
        {/* Left purple panel */}
        <aside className="flex w-[39%] shrink-0 flex-col bg-[#522A68] px-8 py-12 text-white xl:px-[51px]">
          <img
            src={kuda}
            alt="Kuda"
            className="w-[130px] brightness-0 invert"
          />

          <p className="mt-12 text-[11px] font-medium uppercase tracking-wide text-white/80">
            WEB3, MADE EVERYDAY
          </p>

          <h2 className="mt-8 text-[clamp(26px,3.2vw,32px)] xl:text-[clamp(32px,3.6vw,52px)] font-bold leading-[1.3]">
            Your world.
            <br />
            Your money.
            <br />
            Without borders.
          </h2>

          <p className="mt-8 max-w-[330px] text-[16px] leading-relaxed text-white/80">
            Save in digital dollars. Send across borders. Explore web3, with
            confidence.
          </p>

          {/* Balance card */}
          <div className="mt-10 w-full max-w-[410px] rounded-[24px] bg-white/10 p-6">
            <p className="text-[11px] font-medium uppercase">
              YOUR WORLD. YOUR MONEY.
            </p>
            <p className="mt-6 text-[40px] font-bold leading-none">$1,250.00</p>
            <p className="mt-4 text-[14px] text-white/85">
              USD Coin · Base network
            </p>
            <div className="mt-4 flex h-[38px] w-fit items-center gap-1.5 rounded-full bg-[#47D68A] px-5 text-black">
              <span className="text-[13px] font-bold">Lagos</span>
              <GoArrowUpRight aria-hidden="true" className="size-3" />
              <span className="ml-0.5 text-[13px] font-bold">Everywhere</span>
            </div>
          </div>

          <p className="mt-auto pt-12 text-[11px] uppercase tracking-wide text-white/80">
            YOUR NEXT CHAPTER STARTS HERE.
          </p>
        </aside>

        {/* Right side */}
        <div className="flex flex-1 flex-col">
          {/* Top bar */}
          <header className="flex h-[66px] items-center justify-between bg-white px-8 xl:px-11">
            <span className="text-[13px] font-semibold uppercase tracking-wide text-[#756C7E]">
              Web3 Wallet
            </span>
            <button
              type="button"
              onClick={goSignIn}
              className="flex cursor-pointer items-center gap-1 text-[13px] font-medium text-[#522A68]"
            >
              Already have an account? Sign in
              <GoArrowRight aria-hidden="true" />
            </button>
          </header>

          {/* Same width as the sign-up page: 744px wide with 32px padding, so 680px of content */}
          <main className="mx-auto w-full max-w-[744px] px-8 py-16">
            <h2 className="text-[11px] font-bold uppercase tracking-wide text-[#522A68]">
              WEB3, MADE EVERYDAY
            </h2>

            <h1 className="mt-8 max-w-[380px] text-[clamp(28px,2.6vw,36px)] font-bold leading-[1.3] text-[#21162D]">
              The money and web3 app for Africans.
            </h1>

            <p className="mt-5 max-w-[290px] text-[15px] leading-relaxed text-[#756C7E]">
              Save in digital dollars. Send across borders. Explore web3, with
              confidence.
            </p>

            <ol className="mt-8 space-y-4">
              {STEPS.map((step, i) => (
                <li key={step.title} className="rounded-2xl bg-[#F3F1F6] p-5">
                  <p className="text-[15px] font-semibold text-[#522A68]">
                    <span className="mr-2">0{i + 1}</span>
                    {step.title}
                  </p>
                  <p className="mt-1.5 text-[13px] text-[#756C7E]">
                    {step.text}
                  </p>
                </li>
              ))}
            </ol>

            <button
              type="button"
              onClick={goSignUp}
              className="mt-6 flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#522A68] text-[14px] font-semibold text-white"
            >
              Open An Account
              <GoArrowRight aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={goSignIn}
              className="mt-4 h-12 w-full cursor-pointer rounded-xl bg-[#F3F1F6] text-[14px] font-semibold text-[#522A68]"
            >
              Already have an account? Sign In
            </button>
          </main>
        </div>
      </div>
    </>
  );
};

export default OnBoarding;
