import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { GoArrowRight, GoCheck, GoSignOut } from "react-icons/go";
import tick from "../assets/Checkbox2.svg";

// The three status cards. Passkey has a different detail on mobile and desktop.
const STATUS_CARDS = [
  {
    id: "passkey",
    title: "Passkey",
    status: "Enabled",
    mobileDetail: "Face ID · This device",
    desktopDetail: "Device screen lock · This device",
  },
  {
    id: "recovery",
    title: "Recovery",
    status: "Synced",
    mobileDetail: "Keep access to your device account",
    desktopDetail: "Keep access to your device account",
  },
  {
    id: "apps",
    title: "Connected apps",
    status: "0 active",
    mobileDetail: "No apps have access to your wallet",
    desktopDetail: "No apps have access to your wallet",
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
const SecurityWireframe = () => (
  <div
    role="status"
    aria-busy="true"
    className="animate-pulse motion-reduce:animate-none"
  >
    <span className="sr-only">Loading</span>

    {/* ------------------------- Mobile + tablet ------------------------- */}
    <div className="mx-auto w-full max-w-[520px] p-6 pb-28 max-[320px]:px-4 min-[900px]:hidden">
      <div className="flex h-[30px] items-center">
        <Bar className="h-5 w-24" />
      </div>

      <div className="mt-8 flex h-[34px] items-center">
        <Bar className="h-6 w-[75%]" />
      </div>

      <Box className="mt-8 h-25.25 w-full rounded-[18px]" />

      <div className="mt-9 flex flex-col gap-5">
        <Box className="h-20 w-full" />
        <Box className="h-20 w-full" />
        <Box className="h-20 w-full" />
      </div>

      <Box className="mt-9 h-20.75 w-full" />

      <Box className="mt-6 h-13.5 w-full rounded-xl" />
    </div>

    {/* ---------------------------- Desktop ---------------------------- */}
    <div className="hidden w-full max-w-[1208px] px-12 pt-9 pb-12 min-[900px]:block">
      <div className="flex h-[16.5px] items-center">
        <Bar className="h-[6px] w-20" />
      </div>

      <div className="mt-[26px] flex h-10 items-center">
        <Bar className="h-8 w-[min(321px,70%)]" />
      </div>

      <div className="mt-[26px] flex h-5 items-center">
        <Bar className="h-[7px] w-[min(221px,60%)]" />
      </div>

      <Box className="mt-6 h-[123px] w-full rounded-3xl" />

      <div className="mt-6 grid gap-4 min-[1024px]:grid-cols-3">
        <Box className="h-[151px] w-full" />
        <Box className="h-[151px] w-full" />
        <Box className="h-[151px] w-full" />
      </div>

      <Box className="mt-6 h-[113px] w-full" />

      <div className="mt-6 flex gap-3">
        <Box className="h-12 w-[137px] rounded-xl" />
        <Box className="h-12 w-[112px] rounded-xl" />
      </div>
    </div>
  </div>
);

/* -------------------------------- Security -------------------------------- */

const Security = () => {
  const navigate = useNavigate();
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

  // TODO: tell your backend the person logged out and delete the saved login
  // (token), then go to the sign-in page. "replace" means the browser's Back
  // button can't bring the person back into the wallet afterwards.
  const logOut = () => navigate("/signin", { replace: true });

  if (loading) return <SecurityWireframe />;

  return (
    <>
      {/* ------------------------ Mobile + tablet (below 900px) ------------------------ */}
      <div className="mx-auto w-full max-w-[520px] p-6 pb-28 max-[320px]:px-4 min-[900px]:hidden">
        <h1 className="text-[20px] font-extrabold text-[#21162D]">Security</h1>

        <h2 className="mt-8 text-[23px] font-medium text-[#21162D] max-[320px]:text-[20px]">
          Safe is a good feeling.
        </h2>

        {/* The banner */}
        <div className="mt-8 min-h-25.25 w-full rounded-[18px] bg-[#522A68] p-4">
          <div className="flex gap-4">
            <img src={tick} alt="" className="mt-6 shrink-0 self-start" />

            <div className="mt-2 flex min-w-0 flex-col gap-2">
              <h3 className="text-[16px] font-semibold text-white">
                Your wallet is protected
              </h3>
              <p className="text-[12px] font-normal text-white">
                Passkey active · No connected apps
              </p>
            </div>
          </div>
        </div>

        {/* The three status cards */}
        <div className="mt-9 flex flex-col gap-5">
          {STATUS_CARDS.map((card) => (
            <div
              key={card.id}
              className="min-h-20 w-full rounded-2xl bg-[#F6F3F8] p-4"
            >
              <div className="flex justify-between gap-3">
                <div className="flex min-w-0 flex-col gap-3">
                  <h4 className="text-[14px] font-semibold text-[#21162D]">
                    {card.title}
                  </h4>
                  <p className="text-[12px] font-normal text-[#756C7E]">
                    {card.mobileDetail}
                  </p>
                </div>

                <p className="shrink-0 text-[12px] font-semibold whitespace-nowrap text-[#157448]">
                  {card.status}
                </p>
              </div>
            </div>
          ))}
        </div>

        {/* The note */}
        <div className="mt-9 min-h-20.75 w-full rounded-2xl bg-[#F6F3F8] px-5 py-2">
          <div className="flex flex-col gap-2">
            <p className="text-[13px] font-semibold text-[#522A68]">
              Real support will never ask for your keys.
            </p>
            <p className="text-[12px] font-normal text-[#756C7E]">
              Keep your passkeys and recovery details private. Avoid signing
              requests you don’t understand.
            </p>
          </div>
        </div>

        {/* Log out */}
        <button
          type="button"
          onClick={logOut}
          className="mt-6 flex h-13.5 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#F6F3F8] text-[15px] font-semibold text-[#D92D20]"
        >
          <GoSignOut aria-hidden="true" />
          Log out
        </button>
      </div>

      {/* ------------------------------ Desktop (900px and up) ------------------------------ */}
      <div className="hidden w-full max-w-[1208px] px-12 pt-9 pb-12 min-[900px]:block">
        <p className="text-[11px] font-bold tracking-wide text-[#522A68] uppercase">
          SECURITY
        </p>

        <h1 className="mt-[26px] text-[32px] leading-10 font-bold text-[#21162D]">
          Safe is a good feeling.
        </h1>

        <p className="mt-[26px] text-[14px] leading-5 text-[#756C7E]">
          Your wallet security, in one place.
        </p>

        {/* The banner */}
        <section className="mt-6 w-full rounded-3xl bg-[#522A68] p-7">
          <h2 className="flex items-center gap-3.5 text-[24px] leading-8 font-semibold text-white">
            <GoCheck aria-hidden="true" className="size-5 shrink-0 " />
            Your wallet is protected
          </h2>

          <p className="mt-[15px] text-[14px] leading-5 text-white font-normal">
            Passkey active · No connected apps
          </p>
        </section>

        {/* One column on smaller desktops, three columns from 1024px */}
        <div className="mt-6 grid gap-4 min-[1024px]:grid-cols-3">
          {STATUS_CARDS.map((card) => (
            <section
              key={card.id}
              className="rounded-2xl border border-[#EDE9F1] bg-white p-7"
            >
              <h3 className="text-[18px] leading-6 font-medium text-[#21162D]">
                {card.title}
              </h3>

              <p className="mt-[17px] text-[14px] leading-5 font-medium text-[#157448]">
                {card.status}
              </p>

              <p className="mt-4 text-[13px] leading-[18px] text-[#756C7E]">
                {card.desktopDetail}
              </p>
            </section>
          ))}
        </div>

        {/* The note */}
        <section className="mt-6 w-full rounded-2xl border border-[#EDE9F1] bg-[#F6F3F8] px-7 py-[26px]">
          <h2 className="text-[16px] leading-6 font-semibold text-[#522A68]">
            Real support will never ask for your keys.
          </h2>
          <p className="mt-4 text-[14px] leading-5 text-[#756C7E]">
            Keep your passkeys and recovery details private. Avoid signing
            requests you don’t understand.
          </p>
        </section>

        <div className="mt-6 flex gap-3">
          <button
            type="button"
            // TODO: lock the wallet for real, then go to your lock / sign-in screen
            onClick={() => navigate("/")}
            className="flex h-12 cursor-pointer items-center gap-2 rounded-xl bg-[#F6F3F8] px-5 text-[14px] font-semibold text-[#522A68]"
          >
            Lock wallet
            <GoArrowRight aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={logOut}
            className="flex h-12 cursor-pointer items-center gap-2 rounded-xl bg-[#F6F3F8] px-5 text-[14px] font-semibold text-[#D92D20]"
          >
            <GoSignOut aria-hidden="true" />
            Log out
          </button>
        </div>
      </div>
    </>
  );
};

export default Security;
