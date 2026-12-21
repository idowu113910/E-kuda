import { useEffect, useRef, useState } from "react";
import type {
  ChangeEvent,
  ClipboardEvent,
  FormEvent,
  KeyboardEvent,
} from "react";
import { useNavigate } from "react-router-dom";
import {
  GoArrowLeft,
  GoArrowRight,
  GoCheck,
  GoChevronDown,
  GoEye,
  GoEyeClosed,
} from "react-icons/go";
import back from "../assets/back.svg";
import kuda from "../assets/kuda2.svg";
import key from "../assets/passkey.svg";
import wallet from "../assets/wallet.svg";
import pro from "../assets/protetction.svg";
import tick from "../assets/checkbox.svg";
import create from "../assets/kuda3.svg";
import more from "../assets/question mark.svg";
import secure from "../assets/secure.svg";

// How long the wireframe stays on screen (milliseconds)
const WIREFRAME_MS = 1200;

// Lives outside the component, so it resets on a browser refresh but not when
// you move between pages. That way the wireframe shows on refresh only.
let wireframeShown = false;

// Steps shown in the desktop progress bar
const STEPS = ["Your details", "Security", "Ready"];

// The code that counts as correct when REQUIRE_DEMO_CODE is true.
const DEMO_CODE = "482916";
const DEMO_DIGITS = DEMO_CODE.split("");

// false: Verify email works with any six digits (nothing to check against yet).
// true: only the demo code above is accepted, anything else shows an error.
const REQUIRE_DEMO_CODE = false;

// true: the six boxes start filled with the demo code, like the design.
// false: they start empty, and Verify email works once all six are typed.
const PREFILL_CODE = false;
const INITIAL_CODE: string[] = PREFILL_CODE ? DEMO_DIGITS : Array(6).fill("");

// How long a code is valid for (5 minutes)
const CODE_LIFETIME_MS = 5 * 60 * 1000;

/* ------------------- Remember the screen across a refresh ------------------- */

// sessionStorage survives a refresh but is cleared when the tab is closed.
// (Swap to localStorage if it should also survive closing the tab.)
const STORAGE_KEY = "kuda-signup";

type Step = "details" | "verify" | "secure" | "passkey" | "ready";
type FormState = {
  fullName: string;
  email: string;
  phone: string;
  countryCode: string;
};
type Saved = { step: Step; form: FormState; expiresAt: number };

const EMPTY_FORM: FormState = {
  fullName: "",
  email: "",
  phone: "",
  countryCode: "",
};
const EMAIL_RE = /^\S+@\S+\.\S+$/;

/* ------------------------------- Phone number ------------------------------- */

// true: Continue only works once a phone number is filled in.
// false: the phone number is optional (the label says "(optional)").
const PHONE_REQUIRED = true;

// A phone number has to have between these many digits (international numbers
// are at most 15 digits long, without the +)
const PHONE_MIN_DIGITS = 7;
const PHONE_MAX_DIGITS = 15;

const phoneDigits = (value: string) => value.replace(/\D/g, "");

// Empty is fine when the phone number is optional. Anything typed must have a
// sensible number of digits.
const isPhoneValid = (value: string) => {
  const count = phoneDigits(value).length;
  if (count === 0) return !PHONE_REQUIRED;
  return count >= PHONE_MIN_DIGITS && count <= PHONE_MAX_DIGITS;
};

// What the backend receives: only digits, with a + in front if one was typed
// ("+234 801 234 5678" -> "+2348012345678"). Empty when nothing was typed.
const apiPhone = (value: string) => {
  const digits = phoneDigits(value);
  if (!digits) return "";
  return value.trim().startsWith("+") ? `+${digits}` : digits;
};

/* --------------------------------- Passkey --------------------------------- */

// false: the passkey is simulated (a short wait, then it always works), so the
// screen can be designed and tested without a backend. Nothing is created on
// the device, so there is nothing to look at.
// true: the browser's real passkey prompt opens (Face ID, fingerprint or the
// device screen lock) and a real passkey is created. Its id and details are
// printed in the browser console (F12). The challenge is made here for now;
// once your backend is ready, it should send the challenge and store the
// result. Passkeys only work on https:// or localhost.
const REAL_PASSKEY = false;

// How long the simulated passkey takes (milliseconds)
const PASSKEY_DEMO_MS = 1600;

// Creates the passkey. With REAL_PASSKEY on, it returns the credential the
// device made (so it can be checked or sent to a backend). The simulated
// passkey has nothing to return, so it gives back null.
const createPasskey = async (
  name: string,
  email: string,
): Promise<PublicKeyCredential | null> => {
  if (!REAL_PASSKEY) {
    await new Promise((resolve) => setTimeout(resolve, PASSKEY_DEMO_MS));
    return null;
  }

  if (!window.PublicKeyCredential || !navigator.credentials) {
    throw new Error("This device or browser doesn't support passkeys.");
  }

  // TODO: get the challenge from your backend, and send the result back to it
  const challenge = crypto.getRandomValues(new Uint8Array(32));
  const userId = crypto.getRandomValues(new Uint8Array(16));

  const credential = (await navigator.credentials.create({
    publicKey: {
      challenge,
      rp: { name: "Kuda" },
      user: {
        id: userId,
        name: email.trim() || "kuda-user",
        displayName: name.trim() || "Kuda user",
      },
      pubKeyCredParams: [
        { type: "public-key", alg: -7 },
        { type: "public-key", alg: -257 },
      ],
      authenticatorSelection: {
        residentKey: "preferred",
        userVerification: "preferred",
      },
      timeout: 60_000,
    },
  })) as PublicKeyCredential | null;

  // Open the browser console (F12) to see what the device created. The id is
  // what a backend would store next to the person's account.
  if (credential) {
    console.log("Passkey id:", credential.id);
    console.log("Passkey type:", credential.type);
    console.log("Passkey details:", credential);
  }

  return credential;
};

// The message to show when the passkey could not be created
const passkeyErrorText = (err: unknown) => {
  if (err instanceof Error && err.name === "NotAllowedError") {
    return "The request was cancelled or timed out. Please try again.";
  }
  return err instanceof Error && err.message
    ? err.message
    : "Something went wrong. Please try again.";
};

const loadSaved = (): Saved => {
  const fallback: Saved = { step: "details", form: EMPTY_FORM, expiresAt: 0 };
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<Saved>;
    const form: FormState = { ...EMPTY_FORM, ...parsed.form };
    // A screen saved before the phone number existed has no phone
    if (typeof form.phone !== "string") form.phone = "";
    // Only go back to the later screens if there is an email
    const hasEmail = EMAIL_RE.test(String(form.email).trim());
    const step: Step =
      hasEmail &&
      (parsed.step === "verify" ||
        parsed.step === "secure" ||
        parsed.step === "passkey" ||
        parsed.step === "ready")
        ? parsed.step
        : "details";
    return {
      step,
      form,
      expiresAt:
        step === "verify"
          ? typeof parsed.expiresAt === "number" && parsed.expiresAt > 0
            ? parsed.expiresAt
            : Date.now() + CODE_LIFETIME_MS
          : 0,
    };
  } catch {
    return fallback;
  }
};

const saveSession = (data: Saved) => {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // storage blocked (private mode etc.), the screen just won't be remembered
  }
};

/* ----------------------------------- API ----------------------------------- */

// Live site: an EMPTY address on purpose. Requests go to the same address as
// the site (https://e-kuda.vercel.app/api/...) and vercel.json forwards them to
// Render. The browser never talks to Render directly, so there is no CORS
// problem. Local: the address in .env (VITE_API_URL).
const API_URL = import.meta.env.PROD
  ? ""
  : String(import.meta.env.VITE_API_URL ?? "")
      .trim()
      .replace(/\/+$/, "");

// The three endpoints used by this page (all POST, all JSON)
const REGISTER_PATH = "/api/auth/register"; // 1. creates the account, sends the OTP
const RESEND_OTP_PATH = "/api/auth/resend-otp"; // 2. sends the OTP again
const VERIFY_EMAIL_PATH = "/api/auth/verify-email"; // 3. checks the OTP

// A sleeping server (Render's free plan) can take a while to answer the first
// request, so a request is only given up after this long
const REQUEST_TIMEOUT_MS = 60_000;

// A password has to be at least this long before Continue works. The backend
// can have stricter rules (capital letter, number...): its message is shown if
// it says no.
const PASSWORD_MIN_LENGTH = 8;

// The register docs list fullName, email, password and country. Turn this on
// only if your backend also accepts a "phone" field, otherwise it may refuse
// the request.
const SEND_PHONE = false;

// What the verify-email endpoint calls the six digits. Change it here if your
// backend uses another name (for example "code").
const OTP_FIELD = "otp";

// The email is sent in lower case every time, so the same address always
// matches the same account
const apiEmail = (email: string) => email.trim().toLowerCase();

// What gets sent to the backend. If your backend names a field differently,
// change it HERE only, nothing else needs to change.
const registerBody = (form: FormState, password: string) => {
  const phone = apiPhone(form.phone);

  return {
    fullName: form.fullName.trim(),
    email: apiEmail(form.email),
    password,
    country: form.countryCode,
    ...(SEND_PHONE && phone ? { phone } : {}),
  };
};
const verifyBody = (email: string, code: string) => ({
  email: apiEmail(email),
  [OTP_FIELD]: code,
});
const resendBody = (email: string) => ({ email: apiEmail(email) });

// An error that remembers which status the backend answered with (400, 409...)
class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    Object.setPrototypeOf(this, ApiError.prototype);
  }
}

// Finds the message the backend sent back, wherever it put it: a text, a list
// of texts (for example from validation) or a list of { message } objects
const pickMessage = (value: unknown): string => {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return pickMessage(value[0]);
  if (value && typeof value === "object") {
    const o = value as { message?: unknown; msg?: unknown };
    return pickMessage(o.message ?? o.msg);
  }
  return "";
};

// Collects every message in a list of errors, with the field name in front when
// the backend names one (for example "password: must contain a number")
const listMessages = (value: unknown): string[] => {
  if (typeof value === "string") return value ? [value] : [];
  if (Array.isArray(value)) return value.flatMap(listMessages);
  if (value && typeof value === "object") {
    const o = value as Record<string, unknown>;
    const text = pickMessage(o.message ?? o.msg);
    const field = [o.field, o.path, o.param].find(
      (f): f is string => typeof f === "string" && f !== "",
    );
    if (text) return [field ? `${field}: ${text}` : text];
    // { password: "too short", email: ["invalid"] } style
    return Object.entries(o).flatMap(([k, v]) =>
      listMessages(v).map((m) => (m.includes(": ") ? m : `${k}: ${m}`)),
    );
  }
  return [];
};

const readError = (data: unknown): string => {
  if (!data || typeof data !== "object") return "";
  const d = data as {
    message?: unknown;
    errors?: unknown;
    error?: unknown;
    details?: unknown;
  };
  const main = pickMessage(d.message);
  // A generic message like "Validation failed" comes with the real reasons in
  // errors / details. Show both, so the person knows what to fix.
  const detail = [d.errors, d.details, d.error]
    .flatMap(listMessages)
    .filter((m) => m !== main)
    .slice(0, 3)
    .join(" ");
  if (main && detail) return `${main}: ${detail}`;
  return main || detail;
};

// What to say when the backend said no but gave no message of its own
const fallbackMessage = (status: number) => {
  if (status === 400) return "Please check your details and try again.";
  if (status === 409) return "An account with this email already exists.";
  if (status === 429)
    return "Too many tries. Please wait a moment and try again.";
  if (status >= 500) return "The server had a problem. Please try again soon.";
  return `Something went wrong (error ${status}). Please try again.`;
};

// The message to show for anything that went wrong
const errorText = (err: unknown) =>
  err instanceof Error
    ? err.message
    : "Something went wrong. Please try again.";

// Sends JSON to the backend. It throws an ApiError (or Error) whose message is
// safe to show to the person: the backend's own message when there is one.
const postJson = async (path: string, body: unknown): Promise<unknown> => {
  // An empty API_URL is correct on the live site (see above). It is only a
  // mistake locally, where the address has to come from .env.
  if (!import.meta.env.PROD && !API_URL) {
    throw new Error(
      "VITE_API_URL is not set. Add it to your .env file and restart the dev server.",
    );
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch {
    throw new Error(
      controller.signal.aborted
        ? "The server took too long to respond. Please try again."
        : "Can't reach the server. Check your connection and try again.",
    );
  } finally {
    clearTimeout(timer);
  }

  // The body might be empty or not JSON, so read it carefully
  const data: unknown = await res.json().catch(() => null);

  const saidNo =
    !res.ok ||
    (typeof data === "object" &&
      data !== null &&
      (data as { success?: unknown }).success === false);

  if (saidNo) {
    // Open the browser console (F12) to see exactly what the backend said
    console.warn(`${path} answered ${res.status}:`, data);
    throw new ApiError(
      readError(data) || fallbackMessage(res.status),
      res.status,
    );
  }

  return data;
};

// 300 seconds -> "05:00"
const formatTime = (seconds: number) =>
  `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(
    seconds % 60,
  ).padStart(2, "0")}`;

// ISO country codes (UN member states + Palestine). Names come from the browser,
// so there is no big list of names to maintain.
const COUNTRY_CODES =
  "AF AL DZ AD AO AG AR AM AU AT AZ BS BH BD BB BY BE BZ BJ BT BO BA BW BR BN BG BF BI CV KH CM CA CF TD CL CN CO KM CG CD CR CI HR CU CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FJ FI FR GA GM GE DE GH GR GD GT GN GW GY HT HN HU IS IN ID IR IQ IE IL IT JM JP JO KZ KE KI KP KR KW KG LA LV LB LS LR LY LI LT LU MG MW MY MV ML MT MH MR MU MX FM MD MC MN ME MA MZ MM NA NR NP NL NZ NI NE NG MK NO OM PK PW PS PA PG PY PE PH PL PT QA RO RU RW KN LC VC WS SM ST SA SN RS SC SL SG SK SI SB SO ZA SS ES LK SD SR SE CH SY TJ TZ TH TL TG TO TT TN TR TM TV UG UA AE GB US UY UZ VU VA VE VN YE ZM ZW".split(
    " ",
  );

const regionNames =
  typeof Intl !== "undefined" && "DisplayNames" in Intl
    ? new Intl.DisplayNames(["en"], { type: "region" })
    : null;

const COUNTRIES = COUNTRY_CODES.map((code) => ({
  code,
  name: regionNames?.of(code) ?? code,
})).sort((a, b) => a.name.localeCompare(b.name));

// Shared classes so every field looks the same
const labelCls = "text-[13px] font-medium text-[#21162D] min-[900px]:leading-4";
const inputCls =
  "h-13.5 w-full rounded-xl bg-[#F6F3F8] px-4 text-[16px] [@media(pointer:fine)]:text-[14px] font-normal text-[#21162D] outline-none placeholder:font-light placeholder:text-[#21162D]/50 focus:ring-2 focus:ring-[#522A68]/30 min-[900px]:h-12 min-[900px]:px-6";

/* ------------------------------- Wireframes ------------------------------- */

const Bar = ({ className = "" }: { className?: string }) => (
  <div className={`rounded-[3px] bg-[#D9D9D9] ${className}`} />
);

const Box = ({ className = "" }: { className?: string }) => (
  <div className={`rounded-xl bg-[#F0F0F0] ${className}`} />
);

// A dropdown that looks like the other fields (faint text until something is picked)
const SelectField = ({
  id,
  label,
  value,
  placeholder,
  options,
  onChange,
  wrapperClassName = "",
  selectClassName = "",
  chevronClassName = "",
}: {
  id?: string;
  label?: string;
  value: string;
  placeholder: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  wrapperClassName?: string;
  selectClassName?: string;
  chevronClassName?: string;
}) => (
  <div className={`relative ${wrapperClassName}`}>
    <select
      id={id}
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`${inputCls} cursor-pointer appearance-none pr-10 min-[900px]:pr-10 ${
        value ? "" : "font-light text-[#21162D]/50"
      } ${selectClassName}`}
    >
      <option value="" disabled>
        {placeholder}
      </option>
      {options.map((o) => (
        <option key={o.value} value={o.value} className="text-[#21162D]">
          {o.label}
        </option>
      ))}
    </select>
    <GoChevronDown
      aria-hidden="true"
      className={`pointer-events-none absolute top-1/2 right-4 size-3 -translate-y-1/2 text-[#21162D] ${chevronClassName}`}
    />
  </div>
);

// Mobile + tablet wireframe (hidden on desktop). Matches whichever screen is loading.
const Wireframe = ({ step }: { step: Step }) => (
  <main
    role="status"
    aria-busy="true"
    className="mx-auto flex min-h-dvh w-full max-w-[430px] animate-pulse flex-col bg-white px-6.5 pt-6 pb-6 motion-reduce:animate-none max-[320px]:px-4 md:max-w-[520px] min-[900px]:hidden"
  >
    <span className="sr-only">Loading</span>

    {step === "verify" ? (
      <>
        {/* Back button and title */}
        <div className="flex items-center gap-3">
          <Box className="size-[38px] shrink-0" />
          <Bar className="h-[9px] w-[100px]" />
        </div>

        <Bar className="mt-10 h-[7px] w-40" />

        {/* Headline and subtitle */}
        <Bar className="mt-5 h-5 w-[60%]" />
        <Bar className="mt-5 h-[7px] w-[85%]" />

        {/* 6 code boxes */}
        <div className="mt-14 grid grid-cols-6 gap-[9px] max-[320px]:gap-1.5">
          {Array.from({ length: 6 }, (_, i) => (
            <Box key={i} className="h-15.5 w-full max-[320px]:h-12" />
          ))}
        </div>

        <Bar className="mx-auto mt-6 h-[7px] w-32" />
        <Bar className="mx-auto mt-6 h-[7px] w-48" />

        {/* Security note and button */}
        <div className="mt-auto pt-10">
          <Box className="mb-6 h-[88px] w-full rounded-2xl" />
          <Bar className="h-13.5 w-full rounded-[14px]" />
        </div>
      </>
    ) : step === "passkey" ? (
      <>
        {/* Back button and title */}
        <div className="flex items-center gap-3">
          <Box className="size-[38px] shrink-0" />
          <Bar className="h-[9px] w-[100px]" />
        </div>

        <Bar className="mt-12 h-[7px] w-44" />

        {/* Headline and subtitle */}
        <Bar className="mt-5 h-5 w-[70%]" />
        <Bar className="mt-6 h-[7px] w-[80%]" />

        {/* Main card and note */}
        <Box className="mt-14 h-54 w-full rounded-2xl" />
        <Box className="mt-8 h-24 w-full rounded-2xl" />

        {/* Button */}
        <div className="mt-auto pt-10">
          <Bar className="h-13.5 w-full rounded-[14px]" />
        </div>
      </>
    ) : step === "secure" || step === "ready" ? (
      <>
        {/* Back button and title */}
        <div className="flex items-center gap-3">
          <Box className="size-[38px] shrink-0" />
          <Bar className="h-[9px] w-[100px]" />
        </div>

        <Bar className="mt-12 h-[7px] w-40" />

        {/* Headline and subtitle */}
        <Bar className="mt-5 h-5 w-[70%]" />
        <Bar className="mt-[22px] h-5 w-[60%]" />
        <Bar className="mt-6 h-[7px] w-[75%]" />

        {/* 3 cards */}
        <div className="mt-14 flex flex-col gap-8">
          <Box className="h-21 w-full rounded-2xl" />
          <Box className="h-21 w-full rounded-2xl" />
          <Box className="h-21 w-full rounded-2xl" />
        </div>

        {/* Button */}
        <div className="mt-auto pt-10">
          <Bar className="h-13.5 w-full rounded-[14px]" />
        </div>
      </>
    ) : (
      <>
        {/* Back button and title */}
        <div className="flex items-center gap-3">
          <Box className="size-[38px] shrink-0" />
          <Bar className="h-[9px] w-[114px]" />
        </div>

        <Bar className="mt-6 h-[7px] w-40" />

        {/* Headline */}
        <Bar className="mt-6 h-4 w-[70%]" />
        <Bar className="mt-[26px] h-4 w-[50%]" />
        <Bar className="mt-5 h-[7px] w-[85%]" />

        {/* Fields */}
        <Bar className="mt-6 h-[7px] w-14" />
        <Box className="mt-5 h-13.5 w-full" />

        <Bar className="mt-6 h-[7px] w-20" />
        <Box className="mt-5 h-13.5 w-full" />

        {/* Phone number */}
        <Bar className="mt-6 h-[7px] w-[110px]" />
        <Box className="mt-5 h-13.5 w-full" />

        {/* Password */}
        <Bar className="mt-6 h-[7px] w-20" />
        <Box className="mt-5 h-13.5 w-full" />

        <Bar className="mt-6 h-[7px] w-[125px]" />
        <div className="mt-5 flex gap-2.5">
          <Box className="h-13.5 flex-1" />
          <Box className="h-13.5 flex-1" />
        </div>

        {/* Terms */}
        <Bar className="mt-6 h-[7px] w-[87%]" />
        <Bar className="mt-[11px] h-[7px] w-[80%]" />

        {/* Button */}
        <div className="mt-auto pt-10">
          <Bar className="h-13.5 w-full rounded-xl" />
        </div>
      </>
    )}
  </main>
);

// Desktop wireframe (hidden below 900px). Matches whichever screen is loading.
const DesktopWireframe = ({ step }: { step: Step }) => (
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
        <div className="flex gap-2.5">
          <Bar className="h-[3px] flex-1" />
          <Bar className="h-[3px] flex-1" />
          <Bar className="h-[3px] flex-1" />
        </div>
        <Bar className="mt-5 h-[6px] w-40" />

        {step === "verify" ? (
          <>
            <Bar className="mt-7 h-7 w-[45%]" />
            <Bar className="mt-6 h-[6px] w-[50%]" />

            {/* 6 code boxes */}
            <div className="mt-6 grid grid-cols-6 gap-3">
              {Array.from({ length: 6 }, (_, i) => (
                <Box key={i} className="h-[77px] w-full" />
              ))}
            </div>

            <Bar className="mt-6 h-[6px] w-28" />
            <Bar className="mt-6 h-[6px] w-44" />

            <Box className="mt-6 h-[86px] w-full rounded-2xl" />
            <Bar className="mt-[22px] h-[52px] w-full rounded-xl" />
            <Bar className="mt-[22px] h-[52px] w-full rounded-xl" />
          </>
        ) : step === "passkey" ? (
          <>
            <Bar className="mt-6 h-7 w-[45%]" />
            <Bar className="mt-5 h-[6px] w-[60%]" />

            <Box className="mt-[22px] h-[230px] w-full rounded-2xl" />
            <Box className="mt-[22px] h-[92px] w-full rounded-2xl" />

            <Bar className="mt-[22px] h-[52px] w-full rounded-xl" />
            <Bar className="mt-[22px] h-[52px] w-full rounded-xl" />
          </>
        ) : step === "secure" || step === "ready" ? (
          <>
            <Bar className="mt-6 h-7 w-[50%]" />
            <Bar className="mt-3 h-7 w-[65%]" />
            <Bar className="mt-5 h-[6px] w-[45%]" />

            <Box className="mt-[22px] h-[90px] w-full rounded-2xl" />
            <Box className="mt-[22px] h-[90px] w-full rounded-2xl" />
            <Box className="mt-[22px] h-[90px] w-full rounded-2xl" />

            <Bar className="mt-[22px] h-[52px] w-full rounded-xl" />
          </>
        ) : (
          <>
            <Bar className="mt-7 h-7 w-[60%]" />
            <Bar className="mt-6 h-[6px] w-[45%]" />

            <Bar className="mt-6 h-[6px] w-16" />
            <Box className="mt-2.5 h-12 w-full" />
            <Bar className="mt-[22px] h-[6px] w-20" />
            <Box className="mt-2.5 h-12 w-full" />

            {/* Phone number */}
            <Bar className="mt-[22px] h-[6px] w-24" />
            <Box className="mt-2.5 h-12 w-full" />

            {/* Password */}
            <Bar className="mt-[22px] h-[6px] w-20" />
            <Box className="mt-2.5 h-12 w-full" />

            <Bar className="mt-[22px] h-[6px] w-28" />
            <Box className="mt-2.5 h-12 w-full" />

            <Bar className="mt-6 h-[6px] w-[85%]" />
            <Bar className="mt-[22px] h-[52px] w-full rounded-xl" />
          </>
        )}
      </div>
    </div>
  </div>
);

/* ------------------------------------ Verify ------------------------------------ */

// Second screen of the sign-up page (same route, no URL change)
const Verify = ({
  onBack,
  onResend,
  onVerified,
  email,
  expiresAt,
}: {
  onBack: () => void;
  onResend: () => Promise<void>; // asks the backend for a new code
  onVerified: (code: string) => Promise<void>; // checks the code with the backend
  email: string;
  expiresAt: number;
}) => {
  // The six boxes. They start empty (see PREFILL_CODE at the top).
  const [code, setCode] = useState<string[]>(INITIAL_CODE);
  // The message under the boxes ("" when there is nothing to say)
  const [error, setError] = useState("");
  // true while the code is being checked with the backend
  const [verifying, setVerifying] = useState(false);
  // true while a new code is being requested
  const [resending, setResending] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const refs = useRef<(HTMLInputElement | null)[]>([]);

  // Ticks once a second so the countdown moves
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // With empty boxes, the first one is ready to type in straight away
  useEffect(() => {
    if (!PREFILL_CODE) refs.current[0]?.focus();
  }, []);

  const secondsLeft = Math.max(0, Math.ceil((expiresAt - now) / 1000));
  const expired = secondsLeft === 0;
  // The Verify email button becomes clickable as soon as all six boxes have a digit
  const isComplete = code.every((d) => d !== "");

  const handleChange = (i: number, value: string) => {
    const digit = value.replace(/\D/g, "").slice(-1);
    setCode((prev) => prev.map((d, idx) => (idx === i ? digit : d)));
    setError("");
    if (digit && i < 5) refs.current[i + 1]?.focus();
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
      .slice(0, 6);
    if (!digits) return;
    e.preventDefault();
    setCode(Array.from({ length: 6 }, (_, i) => digits[i] ?? ""));
    setError("");
    refs.current[digits.length - 1]?.focus();
  };

  // Asks the backend for a new code. If it agrees, a fresh 5 minutes starts and
  // the boxes are cleared. If not, its message shows under the boxes.
  const handleResend = async () => {
    if (resending || verifying) return;

    setResending(true);
    setError("");
    try {
      await onResend();
      setNow(Date.now());
      setCode(INITIAL_CODE);
      refs.current[0]?.focus();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setResending(false);
    }
  };

  // The Verify email button (or Enter in a box)
  const handleVerify = async (e: FormEvent) => {
    e.preventDefault();
    if (!isComplete || verifying) return;

    if (expired) {
      setError("This code has expired. Tap Resend code to get a new one.");
      return;
    }

    // Only accept the demo code (see REQUIRE_DEMO_CODE at the top)
    if (REQUIRE_DEMO_CODE && code.join("") !== DEMO_CODE) {
      setError("That code isn't right. Check it and try again.");
      return;
    }

    // Ask the backend. If it accepts the code, the next screen opens; if not,
    // its message (wrong code, expired code...) shows under the boxes.
    setVerifying(true);
    setError("");
    try {
      await onVerified(code.join(""));
    } catch (err) {
      setError(errorText(err));
      setVerifying(false);
    }
  };

  return (
    <div className="flex flex-1 flex-col">
      {/* Back button and title (mobile + tablet) */}
      <div className="flex items-center gap-3 min-[900px]:hidden">
        <button
          type="button"
          onClick={onBack}
          aria-label="Go back"
          className="cursor-pointer"
        >
          <img src={back} alt="" />
        </button>

        <h4 className="text-[17px] font-semibold text-[#21162D]">
          Verify email
        </h4>
      </div>

      <p className="mt-10 text-[13px] uppercase text-[#756C7E] min-[900px]:mt-5 min-[900px]:text-[12px] min-[900px]:font-bold min-[900px]:text-[#522A68]">
        STEP 1 OF 3 · VERIFY EMAIL
      </p>

      <h1 className="mt-5 text-[30px] font-bold leading-[42px] text-[#21162D] max-[320px]:text-[24px] max-[320px]:leading-8 min-[900px]:mt-7 min-[900px]:text-[32px] min-[900px]:leading-tight">
        Check your inbox
      </h1>

      <p className="mt-5 text-[14px] leading-[18px] text-[#756C7E] min-[900px]:mt-6">
        Enter the 6-digit code sent to{" "}
        <span className="block break-all min-[900px]:inline">
          {email || "your email"}
        </span>
      </p>

      {/* The boxes, the buttons and everything between them are one form, so
          pressing Enter in a box works like pressing Verify email.
          "contents" keeps the layout exactly as it was. */}
      <form onSubmit={handleVerify} noValidate className="contents">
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

        {/* A wrong or expired code, or a problem reaching the server */}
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
                disabled={resending}
                className="cursor-pointer font-semibold text-[#522A68] underline disabled:cursor-not-allowed disabled:opacity-50"
              >
                {resending ? "Sending…" : "Resend code"}
              </button>
            </>
          ) : (
            `Code expires in ${formatTime(secondsLeft)}`
          )}
        </p>

        {/* Demo hint */}
        {(REQUIRE_DEMO_CODE || PREFILL_CODE) && (
          <p className="mt-6 text-center text-[13px] font-medium text-[#522A68] min-[900px]:text-left min-[900px]:text-[12px]">
            {PREFILL_CODE
              ? "Use the prefilled code for this demo."
              : `For this demo, enter ${DEMO_CODE}.`}
          </p>
        )}

        {/* Security note and buttons: pinned to the bottom on mobile, under the code on desktop */}
        <div className="mt-auto pt-10 min-[900px]:mt-6 min-[900px]:pt-0">
          <div className="mb-6 rounded-2xl bg-[#F6F3F8] px-4 py-[18px] min-[900px]:mb-[22px] min-[900px]:px-6 min-[900px]:py-5">
            <h4 className="text-[14px] font-semibold text-[#522A68]">
              A little security goes a long way
            </h4>
            <p className="mt-2 text-[12px] leading-[18px] text-[#756C7E]">
              Never share a verification code with anyone, including someone
              claiming to be support.
            </p>
          </div>

          {/* Faded and unclickable until all six digits are in. Once they
              are, it is clickable and checks the code with the backend. */}
          <button
            type="submit"
            disabled={!isComplete || verifying}
            className="flex h-13.5 w-full items-center justify-center gap-2 rounded-xl bg-[#522A68] text-[15px] font-semibold text-white enabled:cursor-pointer enabled:hover:bg-[#431F57] disabled:cursor-not-allowed disabled:opacity-40 min-[900px]:h-[52px] min-[900px]:text-[14px]"
          >
            {verifying ? "Verifying…" : "Verify email"}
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
            Back to your details
          </button>
        </div>
      </form>
    </div>
  );
};

/* ------------------------------- Secure wallet ------------------------------- */

// The three cards. On mobile each has its own icon, on desktop a small tick.
const SECURITY_ITEMS = [
  {
    icon: key,
    title: "Create a passkey",
    text: (
      <>
        Use <span className="min-[900px]:hidden">Face ID or </span>your device
        screen lock.
      </>
    ),
  },
  {
    icon: wallet,
    title: "Wallet recovery",
    text: "Synced with your device account.",
  },
  {
    icon: pro,
    title: "Transaction protection",
    text: "Review fees and recipients before sending.",
  },
];

// Step 2 of the sign-up (same page, no URL change)
const SecureWallet = ({
  onBack,
  onContinue,
}: {
  onBack: () => void;
  onContinue: () => void;
}) => {
  return (
    <div className="flex flex-1 flex-col">
      {/* Back button and title (mobile + tablet) */}
      <div className="flex items-center gap-3 min-[900px]:hidden">
        <button
          type="button"
          onClick={onBack}
          aria-label="Go back"
          className="cursor-pointer"
        >
          <img src={back} alt="" />
        </button>

        <h4 className="text-[17px] font-semibold text-[#21162D]">
          Secure wallet
        </h4>
      </div>

      <p className="mt-12 text-[13px] uppercase text-[#756C7E] min-[900px]:mt-5 min-[900px]:text-[12px] min-[900px]:font-bold min-[900px]:text-[#522A68]">
        STEP 2 OF 3 · SECURITY
      </p>

      <h1 className="mt-5 text-[30px] font-bold leading-[42px] text-[#21162D] max-[320px]:text-[24px] max-[320px]:leading-8 min-[900px]:mt-6 min-[900px]:text-[32px] min-[900px]:leading-[46px]">
        Your wallet.
        <br />
        Your peace of mind.
      </h1>

      <p className="mt-6 text-[13px] font-normal text-[#756C7E] min-[900px]:mt-5">
        Protect every sign-in and transaction.
      </p>

      <ul className="mt-14 flex flex-col gap-8 min-[900px]:mt-[22px] min-[900px]:gap-[22px]">
        {SECURITY_ITEMS.map((item) => (
          <li
            key={item.title}
            className="flex min-h-21 gap-3 rounded-2xl bg-[#F6F3F8] px-4 py-4.75 min-[900px]:block min-[900px]:min-h-0 min-[900px]:px-6 min-[900px]:py-[23px]"
          >
            <img
              src={item.icon}
              alt=""
              className="mt-1 size-8.75 shrink-0 min-[900px]:hidden"
            />

            <div className="flex flex-col gap-1 min-[900px]:gap-1.5">
              <h4 className="flex items-center gap-2 text-[15px] font-semibold text-[#522A68] min-[900px]:leading-5">
                <GoCheck
                  aria-hidden="true"
                  className="hidden size-3.5 shrink-0 min-[900px]:block"
                />
                {item.title}
              </h4>

              <p className="text-[12px] font-normal text-[#756C7E] min-[900px]:text-[13px] min-[900px]:leading-[18px]">
                {item.text}
              </p>
            </div>
          </li>
        ))}
      </ul>

      {/* Button: pinned to the bottom on mobile, under the cards on desktop.
          It opens the Create passkey screen. */}
      <div className="mt-auto pt-10 min-[900px]:mt-[22px] min-[900px]:pt-0">
        <button
          type="button"
          onClick={onContinue}
          className="flex h-13.5 w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-[#522A68] text-[15px] font-semibold text-white min-[900px]:h-[52px] min-[900px]:rounded-xl min-[900px]:text-[14px]"
        >
          Create passkey &amp; continue
          <GoArrowRight
            aria-hidden="true"
            className="hidden min-[900px]:block"
          />
        </button>
      </div>
    </div>
  );
};

/* ------------------------------ Create passkey ------------------------------ */

type PasskeyStatus = "idle" | "creating" | "done" | "error";

// The words in the main card, for each state
const PASSKEY_COPY: Record<
  PasskeyStatus,
  { title: string; text: string; button: string }
> = {
  idle: {
    title: "Ready when you are",
    text: "Your device will ask you to confirm with Face ID, a fingerprint or your screen lock.",
    button: "Create passkey",
  },
  creating: {
    title: "Waiting for your device…",
    text: "Confirm on your device to finish creating your passkey.",
    button: "Creating…",
  },
  done: {
    title: "Passkey created",
    text: "You can now sign in and approve transactions with your device.",
    button: "Continue",
  },
  error: {
    title: "Couldn't create your passkey",
    text: "",
    button: "Try again",
  },
};

// Step 2 of the sign-up, second screen (same page, no URL change)
const CreatePasskey = ({
  onBack,
  onContinue,
  name,
  email,
}: {
  onBack: () => void; // back to the Security screen
  onContinue: () => void; // on to the Ready screen
  name: string;
  email: string;
}) => {
  const [status, setStatus] = useState<PasskeyStatus>("idle");
  const [error, setError] = useState("");

  // Stops a late answer from changing the screen after the person has left it
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const busy = status === "creating";
  const copy = PASSKEY_COPY[status];

  // The main button: create the passkey, or move on once it exists
  const handleMain = async () => {
    if (busy) return;

    if (status === "done") {
      onContinue();
      return;
    }

    setStatus("creating");
    setError("");
    try {
      // With REAL_PASSKEY on, this is the credential the device made. Its id
      // and details are printed in the browser console.
      // TODO: send it to your backend here, to store it with the account
      await createPasskey(name, email);
      if (alive.current) setStatus("done");
    } catch (err) {
      if (!alive.current) return;
      setError(passkeyErrorText(err));
      setStatus("error");
    }
  };

  return (
    <div className="flex flex-1 flex-col">
      {/* Back button and title (mobile + tablet) */}
      <div className="flex items-center gap-3 min-[900px]:hidden">
        <button
          type="button"
          onClick={onBack}
          disabled={busy}
          aria-label="Go back"
          className="cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
        >
          <img src={back} alt="" />
        </button>

        <h4 className="text-[17px] font-semibold text-[#21162D]">
          Create passkey
        </h4>
      </div>

      <p className="mt-12 text-[13px] uppercase text-[#756C7E] min-[900px]:mt-5 min-[900px]:text-[12px] min-[900px]:font-bold min-[900px]:text-[#522A68]">
        STEP 2 OF 3 · CREATE PASSKEY
      </p>

      <h1 className="mt-5 text-[30px] font-bold leading-[42px] text-[#21162D] max-[320px]:text-[24px] max-[320px]:leading-8 min-[900px]:mt-6 min-[900px]:text-[32px] min-[900px]:leading-[46px]">
        Create your passkey.
      </h1>

      <p className="mt-6 text-[13px] font-normal text-[#756C7E] min-[900px]:mt-5">
        Sign in with your device instead of a password.
      </p>

      {/* The main card. It changes with the state of the passkey. */}
      <section
        aria-live="polite"
        className="mt-14 flex min-h-54 flex-col items-center rounded-2xl bg-[#F6F3F8] px-4 py-8 text-center min-[900px]:mt-[22px] min-[900px]:px-6 min-[900px]:py-9"
      >
        {status === "done" ? (
          <span
            aria-hidden="true"
            className="flex size-16 shrink-0 items-center justify-center rounded-full bg-[#47D68A] text-[#522A68]"
          >
            <GoCheck className="size-7" />
          </span>
        ) : (
          <span
            aria-hidden="true"
            className={`flex size-16 shrink-0 items-center justify-center rounded-full bg-white ${
              busy ? "animate-pulse motion-reduce:animate-none" : ""
            }`}
          >
            <img src={key} alt="" className="size-9" />
          </span>
        )}

        <h2 className="mt-5 text-[16px] font-semibold text-[#522A68] min-[900px]:text-[18px]">
          {copy.title}
        </h2>

        {status === "error" ? (
          <p
            role="alert"
            className="mt-2 max-w-[340px] text-[13px] leading-[18px] font-medium text-[#E5484D]"
          >
            {error}
          </p>
        ) : (
          <p className="mt-2 max-w-[340px] text-[12px] leading-[18px] font-normal text-[#756C7E] min-[900px]:text-[13px]">
            {copy.text}
          </p>
        )}
      </section>

      {/* The note */}
      <div className="mt-8 rounded-2xl bg-[#F6F3F8] px-4 py-[18px] min-[900px]:mt-[22px] min-[900px]:px-6 min-[900px]:py-5">
        <h4 className="text-[14px] font-semibold text-[#522A68]">
          Private by design
        </h4>
        <p className="mt-2 text-[12px] leading-[18px] text-[#756C7E]">
          Your Face ID or fingerprint never leaves your device. We only keep a
          public key that can&apos;t be used to sign in without it.
        </p>
      </div>

      {/* Buttons: pinned to the bottom on mobile, under the cards on desktop */}
      <div className="mt-auto pt-10 min-[900px]:mt-[22px] min-[900px]:pt-0">
        <button
          type="button"
          onClick={handleMain}
          disabled={busy}
          className="flex h-13.5 w-full items-center justify-center gap-2 rounded-[14px] bg-[#522A68] text-[15px] font-semibold text-white enabled:cursor-pointer enabled:hover:bg-[#431F57] disabled:cursor-not-allowed disabled:opacity-40 min-[900px]:h-[52px] min-[900px]:rounded-xl min-[900px]:text-[14px]"
        >
          {copy.button}
          {!busy && (
            <GoArrowRight
              aria-hidden="true"
              className="hidden min-[900px]:block"
            />
          )}
        </button>

        <button
          type="button"
          onClick={onBack}
          disabled={busy}
          className="mt-[22px] hidden h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#F6F3F8] text-[14px] font-semibold text-[#522A68] disabled:cursor-not-allowed disabled:opacity-40 min-[900px]:flex"
        >
          <GoArrowLeft aria-hidden="true" />
          Back to security
        </button>
      </div>
    </div>
  );
};

/* ---------------------------------- Ready ---------------------------------- */

// The three summary cards. On mobile each has its own picture, on desktop a
// small tick in front of the title (the same idea as the Secure screen).
// TODO: fill the second line of each card from the real sign-up data
const READY_ITEMS = [
  { icon: create, title: "Create An Account", text: "Email verified" },
  { icon: more, title: "More About You", text: "Nigeria · Personal account" },
  {
    icon: secure,
    title: "Secure Your Account",
    text: "Passkey enabled · This device trusted",
  },
];

// Step 3 of the sign-up (same page, no URL change)
const Ready = ({
  onBack,
  onFinish,
}: {
  onBack: () => void;
  onFinish: () => void;
}) => {
  return (
    // Same outer layout as the Verify and Secure screens, so the cards are the
    // same width as theirs: the full width of the column
    <div className="flex flex-1 flex-col">
      {/* Back button and title (mobile + tablet) */}
      <div className="flex items-center gap-3 min-[900px]:hidden">
        <button
          type="button"
          onClick={onBack}
          aria-label="Go back"
          className="cursor-pointer"
        >
          <img src={back} alt="" />
        </button>

        <h4 className="text-[17px] font-semibold text-[#21162D]">
          You're Ready
        </h4>
      </div>

      {/* The tick: your picture on mobile + tablet, a green circle on desktop */}
      <img src={tick} alt="" className="mx-auto mt-10 min-[900px]:hidden" />
      <span
        aria-hidden="true"
        className="mt-[22px] hidden size-18 shrink-0 items-center justify-center rounded-full bg-[#47D68A] text-[#522A68] min-[900px]:flex"
      >
        <GoCheck className="size-7" />
      </span>

      {/* Desktop only, like the other screens */}
      <p className="mt-[22px] hidden text-[12px] font-bold uppercase text-[#522A68] min-[900px]:block">
        STEP 3 OF 3 · YOU'RE READY
      </p>

      <h1 className="mt-8 px-8 text-center text-[30px] font-bold text-[#21162D] max-[320px]:px-0 max-[320px]:text-[24px] max-[320px]:leading-8 min-[900px]:mt-6 min-[900px]:px-0 min-[900px]:text-left min-[900px]:text-[32px] min-[900px]:leading-[46px]">
        Welcome to your
        <br className="hidden min-[900px]:block" /> web3 era, Amara.
      </h1>

      <p className="mt-3 text-center text-[14px] font-normal text-[#756C7E] min-[900px]:mt-5 min-[900px]:text-left">
        Your profile is ready. Your world is open.
      </p>

      <ul className="mt-18 flex flex-col gap-y-5 min-[900px]:mt-[22px] min-[900px]:gap-y-[22px]">
        {READY_ITEMS.map((item) => (
          <li
            key={item.title}
            className="flex min-h-16 gap-2.5 rounded-xl bg-[#F6F3F8] px-4 py-2.75 min-[900px]:block min-[900px]:min-h-0 min-[900px]:rounded-2xl min-[900px]:px-6 min-[900px]:py-3.5"
          >
            <img
              src={item.icon}
              alt=""
              className="shrink-0 min-[900px]:hidden"
            />

            <div className="flex min-w-0 flex-col gap-1">
              <h2 className="flex items-center gap-2 text-[14px] font-semibold text-[#522A68] min-[900px]:leading-5">
                {/* Thicker tick on desktop: a stroke in the same colour is added
                    around the shape. Raise stroke-1 to stroke-2 for even thicker. */}
                <GoCheck
                  aria-hidden="true"
                  className="hidden size-3.5 shrink-0 stroke-current stroke-1 min-[900px]:block"
                />
                {item.title}
              </h2>

              <p className="text-[12px] font-normal text-[#756C7E] min-[900px]:font-semibold min-[900px]:leading-4">
                {item.text}
              </p>
            </div>
          </li>
        ))}
      </ul>

      {/* Button: pinned to the bottom on mobile, under the cards on desktop */}
      <div className="mt-auto pt-10 min-[900px]:mt-[22px] min-[900px]:pt-0">
        <button
          type="button"
          onClick={onFinish}
          className="flex h-13.5 w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-[#522A68] text-[15px] font-semibold text-white min-[900px]:h-[52px] min-[900px]:rounded-xl min-[900px]:text-[14px]"
        >
          Go to my wallet
          <GoArrowRight
            aria-hidden="true"
            className="hidden min-[900px]:block"
          />
        </button>
      </div>
    </div>
  );
};

/* -------------------------------- Create account -------------------------------- */

const SignUp = () => {
  const navigate = useNavigate();

  // Read once on load, so a refresh puts the person back on the same screen
  const [initial] = useState(loadSaved);
  const [step, setStep] = useState<Step>(initial.step);
  const [form, setForm] = useState<FormState>(initial.form);
  const [expiresAt, setExpiresAt] = useState(initial.expiresAt);
  // 0 = Your details (and Verify email), 1 = Security (and Create passkey),
  // 2 = Ready
  const activeStep =
    step === "ready" ? 2 : step === "secure" || step === "passkey" ? 1 : 0;
  const [loading, setLoading] = useState(!wireframeShown);
  // The phone number's red message only shows once the person has left the box
  const [phoneTouched, setPhoneTouched] = useState(false);
  // The password is kept ONLY here, never in the saved form, so it can't end up
  // in the browser's storage. A refresh clears it.
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  // true while "Continue" is waiting for the backend, and the message to show
  // if the backend said no (email already used, server down...)
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  // true when the email is already registered (the backend answered 409)
  const [alreadyRegistered, setAlreadyRegistered] = useState(false);

  // Always holds the latest state, so it can be saved the moment the page is
  // refreshed or closed (before React's effects get a chance to run).
  const latest = useRef<Saved>({ step, form, expiresAt });
  latest.current = { step, form, expiresAt };

  // TODO: point these at your real routes
  const goBack = () => navigate("/");
  const goSignIn = () => navigate("/");
  const goToWallet = () => {
    // Finished: forget the sign-up progress so the next visit starts fresh
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    navigate("/wallet");
  };

  // Changes screen and saves it straight away (not later in an effect), so a
  // refresh right after the change still lands on the same screen
  const moveTo = (nextStep: Step, nextExpiresAt: number) => {
    const next = { step: nextStep, form, expiresAt: nextExpiresAt };
    latest.current = next;
    saveSession(next);
    setStep(nextStep);
    setExpiresAt(nextExpiresAt);
  };

  // Back to the details screen (what they typed stays filled in)
  const goToDetails = () => moveTo("details", 0);

  // The "Resend code" link: asks the backend for a new code. Only when it
  // agrees does a fresh 5 minutes start. If it says no, this throws and the
  // Verify screen shows the backend's message.
  const resendCode = async () => {
    await postJson(RESEND_OTP_PATH, resendBody(form.email));
    moveTo("verify", Date.now() + CODE_LIFETIME_MS);
  };

  // The Verify email button: sends the code to the backend. If it accepts the
  // code, the secure wallet screen (step 2) shows on this page. If not, this
  // throws and the Verify screen shows the backend's message.
  const verifyEmail = async (code: string) => {
    await postJson(VERIFY_EMAIL_PATH, verifyBody(form.email, code));
    moveTo("secure", 0);
  };

  // Back from the secure wallet screen to the verify screen (fresh code time)
  const goBackToVerify = () => moveTo("verify", Date.now() + CODE_LIFETIME_MS);

  // "Create passkey & continue" on the Security screen: the Create passkey
  // screen shows
  const openPasskey = () => moveTo("passkey", 0);

  // Back from the Create passkey screen to the Security screen
  const goBackToSecure = () => moveTo("secure", 0);

  // The passkey exists: show the Ready screen (step 3)
  const goToReady = () => moveTo("ready", 0);

  // Back from the Ready screen to the Create passkey screen
  const goBackToPasskey = () => moveTo("passkey", 0);

  // The phone number: fine when empty (if it is optional) or when it has a
  // sensible number of digits
  const phoneOk = isPhoneValid(form.phone);
  const showPhoneError = phoneTouched && !phoneOk;
  const phoneMessage =
    phoneDigits(form.phone).length === 0
      ? "Enter your phone number."
      : `Enter a valid phone number (${PHONE_MIN_DIGITS} to ${PHONE_MAX_DIGITS} digits).`;

  // Continue stays disabled until every field is filled and the email looks valid
  const isValid =
    form.fullName.trim() !== "" &&
    EMAIL_RE.test(form.email.trim()) &&
    phoneOk &&
    password.length >= PASSWORD_MIN_LENGTH &&
    form.countryCode !== "";

  // Typing in a field also clears the message from a failed Continue
  const clearSubmitError = () => {
    setSubmitError("");
    setAlreadyRegistered(false);
  };

  const update =
    (field: "fullName" | "email") => (e: ChangeEvent<HTMLInputElement>) => {
      clearSubmitError();
      setForm((prev) => ({ ...prev, [field]: e.target.value }));
    };

  // The phone box only takes digits and the characters people write numbers
  // with (+, spaces, dashes, brackets)
  const updatePhone = (e: ChangeEvent<HTMLInputElement>) => {
    clearSubmitError();
    setForm((prev) => ({
      ...prev,
      phone: e.target.value.replace(/[^\d+\-() ]/g, ""),
    }));
  };

  const updatePassword = (e: ChangeEvent<HTMLInputElement>) => {
    clearSubmitError();
    setPassword(e.target.value);
  };

  const changeCountry = (countryCode: string) => {
    clearSubmitError();
    setForm((prev) => ({ ...prev, countryCode }));
  };

  // Runs a request that the "Continue" area is waiting for: the button shows
  // its busy text while it waits
  const runWithBusy = async (task: () => Promise<void>) => {
    setSubmitting(true);
    clearSubmitError();
    try {
      await task();
    } catch (err) {
      setSubmitError(errorText(err));
      // 409: this email already has an account (maybe one that was never verified)
      setAlreadyRegistered(err instanceof ApiError && err.status === 409);
    } finally {
      setSubmitting(false);
    }
  };

  // Continue: creates the account. The backend sends the code to the email, and
  // the verify screen opens (the progress bar stays on step 1).
  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!isValid || submitting) return;

    runWithBusy(async () => {
      await postJson(REGISTER_PATH, registerBody(form, password));
      moveTo("verify", Date.now() + CODE_LIFETIME_MS);
    });
  };

  // For an email that is already registered but was never verified: ask for a
  // new code and go to the verify screen. If it was verified already, the
  // backend says so and its message shows instead.
  const sendNewCode = () => {
    if (submitting) return;

    runWithBusy(async () => {
      await postJson(RESEND_OTP_PATH, resendBody(form.email));
      moveTo("verify", Date.now() + CODE_LIFETIME_MS);
    });
  };

  // Remember the screen (and what was typed), so a refresh stays on it
  useEffect(() => {
    saveSession({ step, form, expiresAt });
  }, [step, form, expiresAt]);

  // One last save right as the page is refreshed, closed or hidden
  useEffect(() => {
    const flush = () => saveSession(latest.current);
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener("pagehide", flush);
    window.addEventListener("beforeunload", flush);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", flush);
      window.removeEventListener("beforeunload", flush);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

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
        <Wireframe step={step} />
        <DesktopWireframe step={step} />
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
            onClick={goSignIn}
            className="flex cursor-pointer items-center gap-1 text-[13px] font-medium text-[#522A68]"
          >
            Already have an account? Sign in
            <GoArrowRight aria-hidden="true" />
          </button>
        </header>

        <main className="mx-auto flex w-full flex-1 flex-col px-6.5 pt-6 pb-6 max-[320px]:px-4 max-md:max-w-[430px] md:max-[900px]:max-w-[520px] min-[900px]:max-w-[744px] min-[900px]:flex-none min-[900px]:px-8 min-[900px]:pt-12 min-[900px]:pb-12">
          {/* Progress bar (desktop only). Finished steps get a green bar and a
              tick, the current step is purple, the rest are grey. */}
          <ol className="hidden gap-3 min-[900px]:flex">
            {STEPS.map((label, i) => {
              const done = i < activeStep;
              const current = i === activeStep;
              return (
                <li
                  key={label}
                  aria-current={current ? "step" : undefined}
                  className="flex-1"
                >
                  <div
                    className={`h-[3px] rounded-full ${
                      done
                        ? "bg-[#47D68A]"
                        : current
                          ? "bg-[#522A68]"
                          : "bg-[#E3DFE8]"
                    }`}
                  />
                  <p
                    className={`mt-2 flex items-center gap-1.5 text-[12px] ${
                      done || current ? "text-[#522A68]" : "text-[#756C7E]"
                    }`}
                  >
                    {done ? (
                      <GoCheck aria-hidden="true" className="size-3" />
                    ) : (
                      <span>{i + 1}</span>
                    )}
                    <span>{label}</span>
                  </p>
                </li>
              );
            })}
          </ol>

          {step === "ready" ? (
            <Ready onBack={goBackToPasskey} onFinish={goToWallet} />
          ) : step === "passkey" ? (
            <CreatePasskey
              onBack={goBackToSecure}
              onContinue={goToReady}
              name={form.fullName}
              email={form.email}
            />
          ) : step === "secure" ? (
            <SecureWallet onBack={goBackToVerify} onContinue={openPasskey} />
          ) : step === "verify" ? (
            <Verify
              onBack={goToDetails}
              onResend={resendCode}
              onVerified={verifyEmail}
              email={form.email.trim()}
              expiresAt={expiresAt}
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
                  Create account
                </h4>
              </div>

              <p className="mt-6 text-[13px] uppercase text-[#756C7E] min-[900px]:mt-5 min-[900px]:text-[12px] min-[900px]:font-bold min-[900px]:text-[#522A68]">
                STEP 1 OF 3 · YOUR DETAILS
              </p>

              <h1 className="mt-5 text-[30px] font-bold leading-[42px] text-[#21162D] max-[320px]:text-[24px] max-[320px]:leading-8 min-[900px]:mt-7 min-[900px]:text-[32px] min-[900px]:leading-tight">
                Your next chapter starts here.
              </h1>

              <p className="mt-5 text-[13px] font-normal text-[#756C7E] min-[900px]:mt-6 min-[900px]:text-[14px]">
                Create an account to get your own web3 wallet.
              </p>

              {/* Full name */}
              <div className="mt-6 flex flex-col gap-5 min-[900px]:gap-2.5">
                <label htmlFor="fullName" className={labelCls}>
                  Full name
                </label>
                <input
                  id="fullName"
                  type="text"
                  placeholder="Full name"
                  autoComplete="name"
                  value={form.fullName}
                  onChange={update("fullName")}
                  className={inputCls}
                />
              </div>

              {/* Email */}
              <div className="mt-6 flex flex-col gap-5 min-[900px]:mt-[22px] min-[900px]:gap-2.5">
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

              {/* Phone number (optional unless PHONE_REQUIRED is true). The
                  red message only appears after the person leaves the box. */}
              <div className="mt-6 flex flex-col gap-5 min-[900px]:mt-[22px] min-[900px]:gap-2.5">
                <label htmlFor="phone" className={labelCls}>
                  Phone number
                  {!PHONE_REQUIRED && (
                    <span className="font-normal text-[#756C7E]">
                      {" "}
                      (optional)
                    </span>
                  )}
                </label>
                <input
                  id="phone"
                  type="tel"
                  inputMode="tel"
                  placeholder="Phone number"
                  autoComplete="tel"
                  maxLength={20}
                  value={form.phone}
                  onChange={updatePhone}
                  onBlur={() => setPhoneTouched(true)}
                  aria-invalid={showPhoneError || undefined}
                  aria-describedby={showPhoneError ? "phone-error" : undefined}
                  className={`${inputCls} ${
                    showPhoneError
                      ? "ring-2 ring-[#E5484D] focus:ring-[#E5484D]"
                      : ""
                  }`}
                />
              </div>

              {showPhoneError && (
                <p
                  id="phone-error"
                  role="alert"
                  className="mt-2 text-[13px] font-medium text-[#E5484D] min-[900px]:text-[12px]"
                >
                  {phoneMessage}
                </p>
              )}

              {/* Password (needs at least PASSWORD_MIN_LENGTH characters) */}
              <div className="mt-6 flex flex-col gap-5 min-[900px]:mt-[22px] min-[900px]:gap-2.5">
                <label htmlFor="password" className={labelCls}>
                  Password
                </label>

                <div className="relative">
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    placeholder={`At least ${PASSWORD_MIN_LENGTH} characters`}
                    autoComplete="new-password"
                    value={password}
                    onChange={updatePassword}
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

              {/* Country: two dropdowns side by side, both listing every country */}
              <div className="mt-6 flex flex-col gap-5 min-[900px]:mt-[22px] min-[900px]:gap-2.5">
                <label htmlFor="country" className={labelCls}>
                  Country of residence
                </label>

                <div className="grid grid-cols-2 gap-2.5">
                  <SelectField
                    id="country"
                    value={form.countryCode}
                    placeholder="Nigeria"
                    options={COUNTRIES.map((c) => ({
                      value: c.code,
                      label: c.name,
                    }))}
                    onChange={changeCountry}
                  />

                  <SelectField
                    label="Country code"
                    value={form.countryCode}
                    placeholder="NG"
                    options={COUNTRIES.map((c) => ({
                      value: c.code,
                      label: c.code,
                    }))}
                    onChange={changeCountry}
                  />
                </div>
              </div>

              <p className="mt-6 text-[13px] font-normal text-[#756C7E] min-[900px]:mt-[22px] min-[900px]:text-[12px]">
                By continuing, you agree to the Terms of Service and Privacy
                Policy. You must be 18 or older.
              </p>

              {/* The backend said no (for example the email is already used) */}
              {submitError && (
                <p
                  role="alert"
                  className="mt-4 text-[13px] font-medium text-[#E5484D]"
                >
                  {submitError}
                  {alreadyRegistered && (
                    <>
                      {" "}
                      <button
                        type="button"
                        onClick={sendNewCode}
                        disabled={submitting}
                        className="cursor-pointer font-semibold text-[#522A68] underline disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Haven&apos;t verified it yet? Send me a new code
                      </button>
                    </>
                  )}
                </p>
              )}

              {/* Button: pinned to the bottom on mobile, sits under the form on desktop */}
              <div className="mt-auto pt-10 min-[900px]:mt-[22px] min-[900px]:pt-0">
                <button
                  type="submit"
                  disabled={!isValid || submitting}
                  className="flex h-13.5 w-full items-center justify-center gap-2 rounded-xl bg-[#522A68] text-[15px] font-semibold text-white enabled:cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 min-[900px]:h-[52px] min-[900px]:text-[14px]"
                >
                  {submitting ? "Creating your account…" : "Continue"}
                  <GoArrowRight
                    aria-hidden="true"
                    className="hidden min-[900px]:block"
                  />
                </button>
              </div>
            </form>
          )}
        </main>
      </div>
    </div>
  );
};

export default SignUp;
