import { useEffect, useRef, useState } from "react";
import type {
  ChangeEvent,
  ClipboardEvent,
  FormEvent,
  KeyboardEvent,
} from "react";
import { useNavigate } from "react-router-dom";
import { GoArrowLeft, GoArrowRight, GoEye, GoEyeClosed } from "react-icons/go";
import back from "../assets/back.svg";
import kuda from "../assets/kuda2.svg";

// How long the wireframe stays on screen (milliseconds)
const WIREFRAME_MS = 1200;

// Lives outside the component, so it resets on a browser refresh but not when
// you move between pages. That way the wireframe shows on refresh only.
let wireframeShown = false;

const EMAIL_RE = /^\S+@\S+\.\S+$/;

type FormState = { email: string; password: string };

/* ----------------------- Remember the screen on refresh ----------------------- */

// "signin" is the sign-in form, "forgot" is the Forgot password screen. Both
// live on this one page (no URL change). sessionStorage survives a refresh but
// is cleared when the tab is closed.
type View = "signin" | "forgot";
const VIEW_KEY = "kuda-signin-view";

const loadView = (): View => {
  try {
    return sessionStorage.getItem(VIEW_KEY) === "forgot" ? "forgot" : "signin";
  } catch {
    return "signin";
  }
};

const saveView = (view: View) => {
  try {
    sessionStorage.setItem(VIEW_KEY, view);
  } catch {
    // storage blocked (private mode etc.), the screen just won't be remembered
  }
};

// Shared classes so every field looks the same (same as the Sign Up page)
const labelCls = "text-[13px] font-medium text-[#21162D] min-[900px]:leading-4";
const inputCls =
  "h-13.5 w-full rounded-xl bg-[#F6F3F8] px-4 text-[14px] font-normal text-[#21162D] outline-none placeholder:font-light placeholder:text-[#21162D]/50 focus:ring-2 focus:ring-[#522A68]/30 min-[900px]:h-12 min-[900px]:px-6";

/* ------------------------------- Wireframes ------------------------------- */

const Bar = ({ className = "" }: { className?: string }) => (
  <div className={`rounded-[3px] bg-[#D9D9D9] ${className}`} />
);

const Box = ({ className = "" }: { className?: string }) => (
  <div className={`rounded-xl bg-[#F0F0F0] ${className}`} />
);

// Mobile + tablet wireframe (hidden on desktop)
const Wireframe = ({ view, stage }: { view: View; stage: ResetStage }) => (
  <main
    role="status"
    aria-busy="true"
    className="mx-auto flex min-h-dvh w-full max-w-[430px] animate-pulse flex-col bg-white px-6.5 pt-6 pb-6 motion-reduce:animate-none max-[320px]:px-4 md:max-w-[520px] min-[900px]:hidden"
  >
    <span className="sr-only">Loading</span>

    {view === "forgot" ? (
      stage === "code" ? (
        <>
          {/* Back button and title */}
          <div className="flex items-center gap-3">
            <Box className="size-[38px] shrink-0" />
            <Bar className="h-[9px] w-[120px]" />
          </div>

          {/* Each block is as tall as the real text, so the wireframe lines up
              with the screen that replaces it. */}
          <div className="mt-6 flex h-5 items-center">
            <Bar className="h-[7px] w-24" />
          </div>

          <div className="mt-5 flex h-8 items-center min-[320px]:h-[42px]">
            <Bar className="h-4 w-[60%]" />
          </div>

          <div className="mt-5 flex h-9 flex-col justify-center gap-[11px]">
            <Bar className="h-[7px] w-[70%]" />
            <Bar className="h-[7px] w-[45%]" />
          </div>

          {/* 6 code boxes */}
          <div className="mt-14 grid grid-cols-6 gap-[9px] max-[320px]:gap-1.5">
            {Array.from({ length: 6 }, (_, i) => (
              <Box key={i} className="h-15.5 w-full max-[320px]:h-12" />
            ))}
          </div>

          <div className="mt-6 flex h-[19.5px] items-center justify-center">
            <Bar className="h-[7px] w-32" />
          </div>

          {/* Security note and button */}
          <div className="mt-auto pt-10">
            <Box className="mb-6 h-[119px] w-full rounded-2xl min-[305px]:h-[101px] min-[320px]:h-[119px] min-[325px]:h-[101px]" />
            <Bar className="h-13.5 w-full rounded-xl" />
          </div>
        </>
      ) : (
        <>
          {/* Back button and title */}
          <div className="flex items-center gap-3">
            <Box className="size-[38px] shrink-0" />
            <Bar className="h-[9px] w-[120px]" />
          </div>

          {/* Label. Each block below is as tall as the real text, so the
              wireframe lines up with the screen that replaces it. */}
          <div className="mt-6 flex h-5 items-center">
            <Bar className="h-[7px] w-28" />
          </div>

          {/* Headline: one line on wider phones, two on narrower ones */}
          <div className="mt-5 flex h-[64px] flex-col justify-center gap-4 min-[302px]:h-8 min-[320px]:h-[84px] min-[320px]:gap-[26px] min-[389px]:h-[42px]">
            <Bar className="h-4 w-[75%]" />
            <Bar className="hidden h-4 w-[45%] max-[301px]:block min-[320px]:max-[388px]:block" />
          </div>

          {/* Subtitle: two lines, or three on the narrowest phones */}
          <div className="mt-5 flex h-[59px] flex-col gap-[12.5px] pt-[6.25px] min-[314px]:h-[39px] min-[320px]:h-[59px] min-[334px]:h-[39px]">
            <Bar className="h-[7px] w-[90%]" />
            <Bar className="h-[7px] w-[70%]" />
            <Bar className="hidden h-[7px] w-[40%] max-[313px]:block min-[320px]:max-[333px]:block" />
          </div>

          {/* Email field */}
          <div className="mt-6 flex flex-col gap-5">
            <div className="flex h-[19.5px] items-center">
              <Bar className="h-[7px] w-24" />
            </div>
            <Box className="h-13.5 w-full" />
          </div>

          {/* Security note */}
          <Box className="mt-6 h-[101px] w-full rounded-2xl min-[768px]:h-[83px]" />

          {/* Button and sign-in line */}
          <div className="mt-auto pt-10">
            <Bar className="h-13.5 w-full rounded-xl" />
            <div className="mt-5 flex h-[19.5px] items-center justify-center">
              <Bar className="h-[7px] w-[50%]" />
            </div>
          </div>
        </>
      )
    ) : (
      <>
        {/* Back button and title */}
        <div className="flex items-center gap-3">
          <Box className="size-[38px] shrink-0" />
          <Bar className="h-[9px] w-20" />
        </div>

        <Bar className="mt-6 h-[7px] w-32" />

        {/* Headline and subtitle */}
        <Bar className="mt-6 h-4 w-[75%]" />
        <Bar className="mt-[26px] h-4 w-[55%]" />
        <Bar className="mt-5 h-[7px] w-[70%]" />

        {/* Fields */}
        <Bar className="mt-6 h-[7px] w-24" />
        <Box className="mt-5 h-13.5 w-full" />

        <Bar className="mt-6 h-[7px] w-20" />
        <Box className="mt-5 h-13.5 w-full" />

        <Bar className="ml-auto mt-4 h-[7px] w-28" />

        {/* Button and sign-up line */}
        <div className="mt-auto pt-10">
          <Bar className="h-13.5 w-full rounded-xl" />
          <Bar className="mx-auto mt-5 h-[7px] w-[60%]" />
        </div>
      </>
    )}
  </main>
);

// Desktop wireframe (hidden below 900px)
const DesktopWireframe = ({
  view,
  stage,
}: {
  view: View;
  stage: ResetStage;
}) => (
  <div
    role="status"
    aria-busy="true"
    className="hidden min-h-dvh animate-pulse bg-[#FAF9FC] motion-reduce:animate-none min-[900px]:flex"
  >
    <span className="sr-only">Loading</span>

    <aside className="w-[39%] shrink-0 bg-[#EFEFEF] px-8 pt-12 pb-8 xl:px-14">
      <Bar className="h-7 w-[108px]" />
      <Bar className="mt-12 h-[6px] w-[120px]" />
      <Bar className="mt-6 h-9 w-[80%]" />
      <Bar className="mt-6 h-9 w-[70%]" />
      <Bar className="mt-6 h-9 w-[90%]" />
      <Bar className="mt-5 h-[6px] w-[60%]" />
      <Bar className="mt-2 h-[6px] w-[50%]" />
      <Bar className="mt-10 h-[234px] w-full max-w-[448px] rounded-[24px]" />
    </aside>

    <div className="flex flex-1 flex-col">
      <div className="flex h-[72px] items-center justify-between bg-white px-8 xl:px-12">
        <Bar className="h-[6px] w-24" />
        <Bar className="h-[6px] w-40" />
      </div>

      <div className="mx-auto w-full max-w-[744px] px-8 pt-12">
        {view === "forgot" ? (
          stage === "code" ? (
            <>
              <div className="flex h-[18px] items-center">
                <Bar className="h-[6px] w-24" />
              </div>

              <div className="mt-7 flex h-10 items-center">
                <Bar className="h-7 w-[45%]" />
              </div>

              <div className="mt-6 flex h-[18px] items-center">
                <Bar className="h-[6px] w-[50%]" />
              </div>

              {/* 6 code boxes */}
              <div className="mt-6 grid grid-cols-6 gap-3">
                {Array.from({ length: 6 }, (_, i) => (
                  <Box key={i} className="h-[77px] w-full" />
                ))}
              </div>

              <div className="mt-6 flex h-[19.5px] items-center">
                <Bar className="h-[6px] w-28" />
              </div>

              <Box className="mt-6 h-[105px] w-full rounded-2xl min-[942px]:h-[87px]" />
              <Bar className="mt-[22px] h-[52px] w-full rounded-xl" />
              <Bar className="mt-[22px] h-[52px] w-full rounded-xl" />
            </>
          ) : (
            <>
              <div className="flex h-[18px] items-center">
                <Bar className="h-[6px] w-28" />
              </div>

              <div className="mt-7 flex h-10 items-center">
                <Bar className="h-7 w-[50%]" />
              </div>

              {/* Subtitle: two lines, one line on wide screens */}
              <div className="mt-6 flex h-[42px] flex-col justify-center gap-[15px] min-[1065px]:h-[21px]">
                <Bar className="h-[6px] w-[75%]" />
                <Bar className="h-[6px] w-[40%] min-[1065px]:hidden" />
              </div>

              <div className="mt-6 flex flex-col gap-2.5">
                <div className="flex h-4 items-center">
                  <Bar className="h-[6px] w-24" />
                </div>
                <Box className="h-12 w-full" />
              </div>

              <Box className="mt-6 h-[87px] w-full rounded-2xl" />

              <Bar className="mt-[22px] h-[52px] w-full rounded-xl" />
              <Bar className="mt-[22px] h-[52px] w-full rounded-xl" />
            </>
          )
        ) : (
          <>
            <Bar className="h-[6px] w-32" />

            <Bar className="mt-7 h-7 w-[55%]" />
            <Bar className="mt-6 h-[6px] w-[45%]" />

            <Bar className="mt-6 h-[6px] w-20" />
            <Box className="mt-2.5 h-12 w-full" />
            <Bar className="mt-[22px] h-[6px] w-20" />
            <Box className="mt-2.5 h-12 w-full" />

            <Bar className="ml-auto mt-4 h-[6px] w-28" />

            <Bar className="mt-[22px] h-[52px] w-full rounded-xl" />
          </>
        )}
      </div>
    </div>
  </div>
);

/* ----------------------------- Forgot password ----------------------------- */

// How long a reset code is valid for (5 minutes)
const RESET_CODE_LIFETIME_MS = 5 * 60 * 1000;
const RESET_CODE_LENGTH = 6;
const MIN_PASSWORD_LENGTH = 8;

// 300 seconds -> "05:00"
const formatTime = (seconds: number) =>
  `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(
    seconds % 60,
  ).padStart(2, "0")}`;

/* ---------------- Remember the reset screen across a refresh ---------------- */

// Only the email and the code screen are remembered. The code itself is never
// saved, and the new-password screen is not remembered (a refresh there starts
// again from the email), so a refresh can never skip the code check.
type ResetStage = "email" | "code" | "password";
type ResetSaved = {
  stage: "email" | "code";
  email: string;
  expiresAt: number; // when the code runs out (only used on the code screen)
};

const RESET_KEY = "kuda-signin-reset";
const EMPTY_RESET: ResetSaved = { stage: "email", email: "", expiresAt: 0 };

const loadReset = (): ResetSaved => {
  try {
    const raw = sessionStorage.getItem(RESET_KEY);
    if (!raw) return EMPTY_RESET;
    const parsed = JSON.parse(raw) as Partial<ResetSaved>;
    const email = typeof parsed.email === "string" ? parsed.email : "";
    const expiresAt =
      typeof parsed.expiresAt === "number" && parsed.expiresAt > 0
        ? parsed.expiresAt
        : 0;
    // Only go back to the code screen if there is an email to send it to
    const stage =
      parsed.stage === "code" && EMAIL_RE.test(email.trim()) && expiresAt > 0
        ? "code"
        : "email";
    return { stage, email, expiresAt: stage === "code" ? expiresAt : 0 };
  } catch {
    return EMPTY_RESET;
  }
};

const saveReset = (data: ResetSaved) => {
  try {
    sessionStorage.setItem(RESET_KEY, JSON.stringify(data));
  } catch {
    // storage blocked (private mode etc.), the screen just won't be remembered
  }
};

const clearReset = () => {
  try {
    sessionStorage.removeItem(RESET_KEY);
  } catch {
    // ignore
  }
};

// Back button and title (mobile + tablet) shared by the three reset screens
const ResetHeader = ({ onBack }: { onBack: () => void }) => (
  <div className="flex items-center gap-3 min-[900px]:hidden">
    <button
      type="button"
      onClick={onBack}
      aria-label="Go back"
      className="cursor-pointer"
    >
      <img src={back} alt="" />
    </button>

    <h4 className="text-[17px] font-semibold text-[#21162D]">Reset password</h4>
  </div>
);

// Same small label above every reset screen's headline
const resetLabelCls =
  "mt-6 text-[13px] uppercase text-[#756C7E] min-[900px]:mt-0 min-[900px]:text-[12px] min-[900px]:font-bold min-[900px]:text-[#522A68]";
const resetTitleCls =
  "mt-5 text-[30px] font-bold leading-[42px] text-[#21162D] max-[320px]:text-[24px] max-[320px]:leading-8 min-[900px]:mt-7 min-[900px]:text-[32px] min-[900px]:leading-tight";

// Screen 1: the email the code is sent to
const ResetEmail = ({
  email,
  onEmailChange,
  onBack,
  onSend,
}: {
  email: string;
  onEmailChange: (value: string) => void;
  onBack: () => void;
  onSend: () => void;
}) => {
  // The button stays faded until the email looks valid
  const isValid = EMAIL_RE.test(email.trim());

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!isValid) return;
    // TODO: ask your backend to email a reset code to this address. Go on to
    // the next screen whether or not the email has an account, so nobody can
    // use this form to find out who is registered.
    onSend();
  };

  return (
    <div className="flex flex-1 flex-col">
      <form onSubmit={handleSubmit} noValidate className="contents">
        <ResetHeader onBack={onBack} />

        <p className={resetLabelCls}>RESET ACCESS</p>

        <h1 className={resetTitleCls}>Forgot your password?</h1>

        <p className="mt-5 text-[13px] font-normal text-[#756C7E] min-[900px]:mt-6 min-[900px]:text-[14px]">
          Enter the email linked to your account and we'll send you a code to
          reset your password.
        </p>

        {/* Email */}
        <div className="mt-6 flex flex-col gap-5 min-[900px]:gap-2.5">
          <label htmlFor="reset-email" className={labelCls}>
            Email address
          </label>
          <input
            id="reset-email"
            type="email"
            placeholder="Email address"
            autoComplete="email"
            value={email}
            onChange={(e) => onEmailChange(e.target.value)}
            className={inputCls}
          />
        </div>

        <div className="mt-6 rounded-2xl bg-[#F6F3F8] px-4 py-[18px] min-[900px]:px-6 min-[900px]:py-5">
          <h4 className="text-[14px] font-semibold text-[#522A68]">
            A little security goes a long way
          </h4>
          <p className="mt-2 text-[12px] leading-[18px] text-[#756C7E]">
            We'll never ask for your password by email, message or phone call.
          </p>
        </div>

        {/* Buttons: pinned to the bottom on mobile, under the form on desktop */}
        <div className="mt-auto pt-10 min-[900px]:mt-[22px] min-[900px]:pt-0">
          <button
            type="submit"
            disabled={!isValid}
            className="flex h-13.5 w-full items-center justify-center gap-2 rounded-xl bg-[#522A68] text-[15px] font-semibold text-white enabled:cursor-pointer enabled:hover:bg-[#431F57] disabled:cursor-not-allowed disabled:opacity-40 min-[900px]:h-[52px] min-[900px]:text-[14px]"
          >
            Send reset code
            <GoArrowRight
              aria-hidden="true"
              className="hidden min-[900px]:block"
            />
          </button>

          <button
            type="button"
            onClick={onBack}
            className="mt-[22px] hidden h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#F6F3F8] text-[14px] font-semibold text-[#522A68] min-[900px]:flex"
          >
            <GoArrowLeft aria-hidden="true" />
            Back to sign in
          </button>

          {/* Mobile only: the desktop top bar and the button above cover this */}
          <p className="mt-5 text-center text-[13px] font-semibold text-[#522A68] min-[900px]:hidden">
            Remembered it?{" "}
            <button
              type="button"
              onClick={onBack}
              className="cursor-pointer font-semibold underline"
            >
              Sign in
            </button>
          </p>
        </div>
      </form>
    </div>
  );
};

// Screen 2: the six-digit code from the email (same boxes as Verify email)
const ResetCode = ({
  email,
  expiresAt,
  onBack,
  onResend,
  onVerified,
}: {
  email: string;
  expiresAt: number;
  onBack: () => void;
  onResend: () => void;
  onVerified: (code: string) => void;
}) => {
  const [code, setCode] = useState<string[]>(Array(RESET_CODE_LENGTH).fill(""));
  const [error, setError] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const refs = useRef<(HTMLInputElement | null)[]>([]);

  // Ticks once a second so the countdown moves
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // The first box is ready to type in straight away
  useEffect(() => {
    refs.current[0]?.focus();
  }, []);

  const secondsLeft = Math.max(0, Math.ceil((expiresAt - now) / 1000));
  const expired = secondsLeft === 0;
  // The button becomes clickable as soon as every box has a digit
  const isComplete = code.every((d) => d !== "");

  const handleChange = (i: number, value: string) => {
    const digit = value.replace(/\D/g, "").slice(-1);
    setCode((prev) => prev.map((d, idx) => (idx === i ? digit : d)));
    setError("");
    if (digit && i < RESET_CODE_LENGTH - 1) refs.current[i + 1]?.focus();
  };

  const handleKeyDown = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !code[i] && i > 0)
      refs.current[i - 1]?.focus();
  };

  // Pasting a full code fills every box
  const handlePaste = (e: ClipboardEvent<HTMLDivElement>) => {
    const digits = e.clipboardData
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, RESET_CODE_LENGTH);
    if (!digits) return;
    e.preventDefault();
    setCode(
      Array.from({ length: RESET_CODE_LENGTH }, (_, i) => digits[i] ?? ""),
    );
    setError("");
    refs.current[digits.length - 1]?.focus();
  };

  const handleResend = () => {
    // TODO: ask your backend to send a new code
    onResend();
    setNow(Date.now());
    setCode(Array(RESET_CODE_LENGTH).fill(""));
    setError("");
    refs.current[0]?.focus();
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!isComplete) return;

    if (expired) {
      setError("This code has expired. Tap Resend code to get a new one.");
      return;
    }

    // TODO: check the code with your backend. Only go on when it says the code
    // is right; if not, show its message with setError(...).
    onVerified(code.join(""));
  };

  return (
    <div className="flex flex-1 flex-col">
      <ResetHeader onBack={onBack} />

      <p className={resetLabelCls}>ENTER CODE</p>

      <h1 className={resetTitleCls}>Check your inbox</h1>

      <p className="mt-5 text-[14px] leading-[18px] text-[#756C7E] min-[900px]:mt-6">
        Enter the 6-digit code sent to{" "}
        <span className="block break-all min-[900px]:inline">
          {email || "your email"}
        </span>
      </p>

      <form onSubmit={handleSubmit} noValidate className="contents">
        {/* 6 code boxes */}
        <div
          onPaste={handlePaste}
          className="mt-14 grid grid-cols-6 gap-[9px] max-[320px]:gap-1.5 min-[900px]:mt-6 min-[900px]:gap-3"
        >
          {code.map((digit, i) => (
            <input
              key={i}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="text"
              inputMode="numeric"
              autoComplete={i === 0 ? "one-time-code" : "off"}
              maxLength={1}
              value={digit}
              aria-label={`Digit ${i + 1}`}
              aria-invalid={error !== "" || undefined}
              onChange={(e) => handleChange(i, e.target.value)}
              onKeyDown={(e) => handleKeyDown(i, e)}
              onFocus={(e) => e.target.select()}
              className={`h-15.5 w-full min-w-0 rounded-xl bg-[#F6F3F8] text-center text-[24px] font-semibold text-[#522A68] outline-none focus:ring-2 max-[320px]:h-12 max-[320px]:text-[20px] min-[900px]:h-[77px] min-[900px]:text-[30px] ${
                error
                  ? "ring-2 ring-[#E5484D] focus:ring-[#E5484D]"
                  : "focus:ring-[#522A68]/30"
              }`}
            />
          ))}
        </div>

        {/* A wrong or expired code */}
        {error && (
          <p
            role="alert"
            className="mt-4 text-center text-[13px] font-medium text-[#E5484D] min-[900px]:text-left"
          >
            {error}
          </p>
        )}

        {/* Countdown. When it runs out, the person can ask for a new code. */}
        <p
          aria-live="polite"
          className="mt-6 text-center text-[13px] text-[#756C7E] min-[900px]:text-left"
        >
          {expired ? (
            <>
              Code expired.{" "}
              <button
                type="button"
                onClick={handleResend}
                className="cursor-pointer font-semibold text-[#522A68] underline"
              >
                Resend code
              </button>
            </>
          ) : (
            `Code expires in ${formatTime(secondsLeft)}`
          )}
        </p>

        {/* Security note and buttons: pinned to the bottom on mobile, under the code on desktop */}
        <div className="mt-auto pt-10 min-[900px]:mt-6 min-[900px]:pt-0">
          <div className="mb-6 rounded-2xl bg-[#F6F3F8] px-4 py-[18px] min-[900px]:mb-[22px] min-[900px]:px-6 min-[900px]:py-5">
            <h4 className="text-[14px] font-semibold text-[#522A68]">
              A little security goes a long way
            </h4>
            <p className="mt-2 text-[12px] leading-[18px] text-[#756C7E]">
              Never share a reset code with anyone, including someone claiming
              to be support.
            </p>
          </div>

          <button
            type="submit"
            disabled={!isComplete}
            className="flex h-13.5 w-full items-center justify-center gap-2 rounded-xl bg-[#522A68] text-[15px] font-semibold text-white enabled:cursor-pointer enabled:hover:bg-[#431F57] disabled:cursor-not-allowed disabled:opacity-40 min-[900px]:h-[52px] min-[900px]:text-[14px]"
          >
            Verify code
            <GoArrowRight
              aria-hidden="true"
              className="hidden min-[900px]:block"
            />
          </button>

          <button
            type="button"
            onClick={onBack}
            className="mt-[22px] hidden h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#F6F3F8] text-[14px] font-semibold text-[#522A68] min-[900px]:flex"
          >
            <GoArrowLeft aria-hidden="true" />
            Back
          </button>
        </div>
      </form>
    </div>
  );
};

// Screen 3: the new password
const ResetPassword = ({
  onBack,
  onDone,
}: {
  onBack: () => void;
  onDone: () => void;
}) => {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const mismatch = confirm !== "" && confirm !== password;
  // Faded until the password is long enough and both boxes match
  const isValid =
    password.length >= MIN_PASSWORD_LENGTH && confirm === password;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!isValid) return;
    // TODO: send the new password (and the code) to your backend. Only go on
    // when it says the password was changed.
    onDone();
  };

  // Both boxes share one eye button, so they always show or hide together
  const eyeButton = (
    <button
      type="button"
      onClick={() => setShowPassword((prev) => !prev)}
      aria-label={showPassword ? "Hide passwords" : "Show passwords"}
      aria-pressed={showPassword}
      className="absolute top-1/2 right-4 -translate-y-1/2 cursor-pointer text-[#756C7E] hover:text-[#522A68] min-[900px]:right-5"
    >
      {showPassword ? (
        <GoEyeClosed aria-hidden="true" className="size-4" />
      ) : (
        <GoEye aria-hidden="true" className="size-4" />
      )}
    </button>
  );

  return (
    <div className="flex flex-1 flex-col">
      <form onSubmit={handleSubmit} noValidate className="contents">
        <ResetHeader onBack={onBack} />

        <p className={resetLabelCls}>NEW PASSWORD</p>

        <h1 className={resetTitleCls}>Create a new password</h1>

        <p className="mt-5 text-[13px] font-normal text-[#756C7E] min-[900px]:mt-6 min-[900px]:text-[14px]">
          Use at least {MIN_PASSWORD_LENGTH} characters you haven't used before.
        </p>

        {/* New password */}
        <div className="mt-6 flex flex-col gap-5 min-[900px]:gap-2.5">
          <label htmlFor="new-password" className={labelCls}>
            New password
          </label>
          <div className="relative">
            <input
              id="new-password"
              type={showPassword ? "text" : "password"}
              placeholder="New password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={`${inputCls} pr-12 min-[900px]:pr-14`}
            />
            {eyeButton}
          </div>
        </div>

        {/* Confirm password */}
        <div className="mt-6 flex flex-col gap-5 min-[900px]:mt-[22px] min-[900px]:gap-2.5">
          <label htmlFor="confirm-password" className={labelCls}>
            Confirm password
          </label>
          <input
            id="confirm-password"
            type={showPassword ? "text" : "password"}
            placeholder="Confirm password"
            autoComplete="new-password"
            value={confirm}
            aria-invalid={mismatch || undefined}
            onChange={(e) => setConfirm(e.target.value)}
            className={`${inputCls} ${mismatch ? "ring-2 ring-[#E5484D] focus:ring-[#E5484D]" : ""}`}
          />
        </div>

        {mismatch && (
          <p
            role="alert"
            className="mt-4 text-[13px] font-medium text-[#E5484D]"
          >
            The two passwords don't match.
          </p>
        )}

        {/* Buttons: pinned to the bottom on mobile, under the form on desktop */}
        <div className="mt-auto pt-10 min-[900px]:mt-[22px] min-[900px]:pt-0">
          <button
            type="submit"
            disabled={!isValid}
            className="flex h-13.5 w-full items-center justify-center gap-2 rounded-xl bg-[#522A68] text-[15px] font-semibold text-white enabled:cursor-pointer enabled:hover:bg-[#431F57] disabled:cursor-not-allowed disabled:opacity-40 min-[900px]:h-[52px] min-[900px]:text-[14px]"
          >
            Reset password
            <GoArrowRight
              aria-hidden="true"
              className="hidden min-[900px]:block"
            />
          </button>

          <button
            type="button"
            onClick={onBack}
            className="mt-[22px] hidden h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#F6F3F8] text-[14px] font-semibold text-[#522A68] min-[900px]:flex"
          >
            <GoArrowLeft aria-hidden="true" />
            Back
          </button>
        </div>
      </form>
    </div>
  );
};

// Forgot password: email -> code -> new password, all on this page (no URL
// change). Back goes one screen back; from the first screen it goes to Sign in.
const ForgotPassword = ({
  onBack,
  saved,
  initialEmail,
}: {
  onBack: () => void;
  saved: ResetSaved; // what was remembered before a refresh (or nothing)
  initialEmail: string; // whatever was already typed on the sign-in form
}) => {
  const [stage, setStage] = useState<ResetStage>(saved.stage);
  const [email, setEmail] = useState(saved.email || initialEmail);
  const [expiresAt, setExpiresAt] = useState(saved.expiresAt);

  // Remember the screen, so a refresh stays on it. The new-password screen is
  // saved as "email" on purpose (see the note at the top of this section).
  useEffect(() => {
    saveReset({
      stage: stage === "code" ? "code" : "email",
      email,
      expiresAt: stage === "code" ? expiresAt : 0,
    });
  }, [stage, email, expiresAt]);

  const startCodeTimer = () =>
    setExpiresAt(Date.now() + RESET_CODE_LIFETIME_MS);

  if (stage === "password") {
    return (
      <ResetPassword
        onBack={() => setStage("email")}
        onDone={onBack} // password changed: back to the sign-in form
      />
    );
  }

  if (stage === "code") {
    return (
      <ResetCode
        email={email.trim()}
        expiresAt={expiresAt}
        onBack={() => setStage("email")}
        onResend={startCodeTimer}
        onVerified={() => setStage("password")}
      />
    );
  }

  return (
    <ResetEmail
      email={email}
      onEmailChange={setEmail}
      onBack={onBack}
      onSend={() => {
        startCodeTimer();
        setStage("code");
      }}
    />
  );
};

/* --------------------------------- Sign in --------------------------------- */

const SignIn = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(!wireframeShown);
  const [view, setViewState] = useState<View>(loadView);
  // What the Forgot password screens remembered before a refresh
  const [reset, setReset] = useState<ResetSaved>(loadReset);
  const [form, setForm] = useState<FormState>({ email: "", password: "" });
  const [showPassword, setShowPassword] = useState(false);

  // TODO: point these at your real routes
  const goBack = () => navigate("/");
  const goSignUp = () => navigate("/signup");

  // Switches between the sign-in form and Forgot password (saved, so a refresh
  // stays on the same screen)
  const setView = (next: View) => {
    saveView(next);
    setViewState(next);
  };
  const goForgotPassword = () => {
    // Opened from Sign in, so it always starts on the email screen
    setReset(EMPTY_RESET);
    setView("forgot");
  };
  const goToSignIn = () => {
    // Leaving the reset flow forgets how far it got
    clearReset();
    setReset(EMPTY_RESET);
    setView("signin");
  };

  // The button stays faded until the email looks valid and a password is typed
  const isValid = EMAIL_RE.test(form.email.trim()) && form.password !== "";

  const update =
    (field: keyof FormState) => (e: ChangeEvent<HTMLInputElement>) =>
      setForm((prev) => ({ ...prev, [field]: e.target.value }));

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!isValid) return;
    // TODO: send the email and password to your backend. Only go on when it
    // says they are right.
    navigate("/wallet");
  };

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
        <Wireframe view={view} stage={reset.stage} />
        <DesktopWireframe view={view} stage={reset.stage} />
      </>
    );
  }

  return (
    <div className="min-h-dvh bg-white min-[900px]:flex min-[900px]:bg-[#FAF9FC]">
      {/* Left purple panel (desktop only) */}
      <aside className="hidden w-[39%] shrink-0 flex-col bg-[#522A68] px-8 pt-12 pb-8 text-white min-[900px]:flex xl:px-14">
        <img src={kuda} alt="Kuda" className="w-[140px] brightness-0 invert" />

        <p className="mt-12 text-[12px] font-medium uppercase tracking-wide text-white/80">
          WEB3, MADE EVERYDAY
        </p>

        <h2 className="mt-6 text-[clamp(32px,3.2vw,40px)] font-bold leading-[1.45] xl:text-[clamp(40px,3.4vw,48px)]">
          Your world.
          <br />
          Your money.
          <br />
          Without borders.
        </h2>

        <p className="mt-5 max-w-[380px] text-[16px] leading-[23px] text-white/80">
          Save in digital dollars. Send across borders.
          <br className="hidden xl:block" /> Explore web3, with confidence.
        </p>

        {/* Balance card */}
        <div className="mt-10 w-full max-w-[448px] rounded-[24px] bg-white/10 p-7">
          <p className="text-[11px] font-medium uppercase">
            YOUR WORLD. YOUR MONEY.
          </p>
          <p className="mt-6 text-[44px] font-bold leading-none">$1,250.00</p>
          <p className="mt-6 text-[14px] text-white/85">
            USD Coin · Base network
          </p>
          <div className="mt-3.5 flex h-[38px] w-fit items-center gap-1.5 rounded-full bg-[#47D68A] px-4 text-black">
            <span className="text-[13px] font-bold">Lagos</span>
            <span aria-hidden="true" className="text-[12px]">
              ↗
            </span>
            <span className="ml-0.5 text-[13px] font-bold">Everywhere</span>
          </div>
        </div>

        <p className="mt-auto pt-12 text-[12px] uppercase tracking-wide text-white/80">
          YOUR NEXT CHAPTER STARTS HERE.
        </p>
      </aside>

      {/* Right side */}
      <div className="flex min-h-dvh flex-1 flex-col">
        {/* Top bar (desktop only) */}
        <header className="hidden h-[72px] items-center justify-between bg-white px-8 min-[900px]:flex xl:px-12">
          <span className="text-[14px] font-semibold uppercase tracking-wide text-[#756C7E]">
            Web3 Wallet
          </span>
          <button
            type="button"
            onClick={view === "forgot" ? goToSignIn : goSignUp}
            className="flex cursor-pointer items-center gap-1 text-[13px] font-medium text-[#522A68]"
          >
            {view === "forgot"
              ? "Remembered it? Sign in"
              : "New to Kuda? Open an account"}
            <GoArrowRight aria-hidden="true" />
          </button>
        </header>

        <main className="mx-auto flex w-full flex-1 flex-col px-6.5 pt-6 pb-6 max-[320px]:px-4 max-md:max-w-[430px] md:max-[900px]:max-w-[520px] min-[900px]:max-w-[744px] min-[900px]:flex-none min-[900px]:px-8 min-[900px]:pt-12 min-[900px]:pb-12">
          {view === "forgot" ? (
            <ForgotPassword
              onBack={goToSignIn}
              saved={reset}
              initialEmail={form.email.trim()}
            />
          ) : (
            <form onSubmit={handleSubmit} noValidate className="contents">
              {/* Back button and title (mobile + tablet) */}
              <div className="flex items-center gap-3 min-[900px]:hidden">
                <button
                  type="button"
                  onClick={goBack}
                  aria-label="Go back"
                  className="cursor-pointer"
                >
                  <img src={back} alt="" />
                </button>

                <h4 className="text-[17px] font-semibold text-[#21162D]">
                  Sign in
                </h4>
              </div>

              <p className="mt-6 text-[13px] uppercase text-[#756C7E] min-[900px]:mt-0 min-[900px]:text-[12px] min-[900px]:font-bold min-[900px]:text-[#522A68]">
                WELCOME BACK
              </p>

              <h1 className="mt-5 text-[30px] font-bold leading-[42px] text-[#21162D] max-[320px]:text-[24px] max-[320px]:leading-8 min-[900px]:mt-7 min-[900px]:text-[32px] min-[900px]:leading-tight">
                Good to see you again.
              </h1>

              <p className="mt-5 text-[13px] font-normal text-[#756C7E] min-[900px]:mt-6 min-[900px]:text-[14px]">
                Sign in to your web3 wallet.
              </p>

              {/* Email */}
              <div className="mt-6 flex flex-col gap-5 min-[900px]:gap-2.5">
                <label htmlFor="email" className={labelCls}>
                  Email address
                </label>
                <input
                  id="email"
                  type="email"
                  placeholder="Email address"
                  autoComplete="email"
                  value={form.email}
                  onChange={update("email")}
                  className={inputCls}
                />
              </div>

              {/* Password */}
              <div className="mt-6 flex flex-col gap-5 min-[900px]:mt-[22px] min-[900px]:gap-2.5">
                <label htmlFor="password" className={labelCls}>
                  Password
                </label>

                <div className="relative">
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="Password"
                    autoComplete="current-password"
                    value={form.password}
                    onChange={update("password")}
                    className={`${inputCls} pr-12 min-[900px]:pr-14`}
                  />

                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
                    aria-pressed={showPassword}
                    className="absolute top-1/2 right-4 -translate-y-1/2 cursor-pointer text-[#756C7E] hover:text-[#522A68] min-[900px]:right-5"
                  >
                    {showPassword ? (
                      <GoEyeClosed aria-hidden="true" className="size-4" />
                    ) : (
                      <GoEye aria-hidden="true" className="size-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={goForgotPassword}
                className="mt-4 w-fit cursor-pointer self-end text-[13px] font-semibold text-[#522A68] min-[900px]:mt-3 min-[900px]:text-[12px]"
              >
                Forgot password?
              </button>

              {/* Button: pinned to the bottom on mobile, sits under the form on desktop */}
              <div className="mt-auto pt-10 min-[900px]:mt-[22px] min-[900px]:pt-0">
                <button
                  type="submit"
                  disabled={!isValid}
                  className="flex h-13.5 w-full items-center justify-center gap-2 rounded-xl bg-[#522A68] text-[15px] font-semibold text-white enabled:cursor-pointer enabled:hover:bg-[#431F57] disabled:cursor-not-allowed disabled:opacity-40 min-[900px]:h-[52px] min-[900px]:text-[14px]"
                >
                  Sign in
                  <GoArrowRight
                    aria-hidden="true"
                    className="hidden min-[900px]:block"
                  />
                </button>

                {/* Mobile only: the desktop top bar already has this link */}
                <p className="mt-5 text-center text-[13px] font-semibold text-[#522A68] min-[900px]:hidden">
                  New to Kuda?{" "}
                  <button
                    type="button"
                    onClick={goSignUp}
                    className="cursor-pointer font-semibold underline"
                  >
                    Open an account
                  </button>
                </p>
              </div>
            </form>
          )}
        </main>
      </div>
    </div>
  );
};

export default SignIn;
