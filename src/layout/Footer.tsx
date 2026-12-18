import { flushSync } from "react-dom";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import type { MouseEvent } from "react";
import { GoArrowUpRight } from "react-icons/go";
import kuda from "../assets/kuda2.svg";
import wallet from "../assets/wallet2.svg";
import activity from "../assets/Activity.svg";
import explore from "../assets/explore.svg";
import security from "../assets/security.svg";

// The four tabs. Each one is a page in App.tsx.
const TABS = [
  { to: "/wallet", label: "Wallet", icon: wallet },
  { to: "/activity", label: "Activity", icon: activity },
  { to: "/explore", label: "Explore", icon: explore },
  { to: "/security", label: "Security", icon: security },
];

// Figma interactions on the tabs: Dissolve · Ease out
//  - desktop sidebar: 180ms
//  - mobile bottom bar: 200ms
const SIDEBAR_DISSOLVE_MS = 180;
const MOBILE_DISSOLVE_MS = 200;
const DISSOLVE_EASING = "ease-out";

// Adds the timing above once, so it never depends on a CSS file. It only
// applies while a tab click is animating (the data-sidebar-dissolve flag on
// <html>), so the other animations on the pages keep their own timing. The
// duration comes from a variable that each click sets (desktop or mobile).
const ensureSidebarDissolveStyle = () => {
  if (document.getElementById("sidebar-dissolve-style")) return;
  const style = document.createElement("style");
  style.id = "sidebar-dissolve-style";
  const sel = (part: string) =>
    `html[data-sidebar-dissolve]::view-transition-${part}(root)`;
  style.textContent = `${sel("group")},${sel("old")},${sel("new")}{animation-duration:var(--sidebar-dissolve-ms,${SIDEBAR_DISSOLVE_MS}ms);animation-timing-function:${DISSOLVE_EASING};}`;
  document.head.appendChild(style);
};

// Tab clicks run one after the other: a click made while another one is
// still animating waits for it to finish, then plays its own animation.
let sidebarQueue: Promise<void> = Promise.resolve();

const goWithDissolve = (go: () => void, durationMs: number) => {
  sidebarQueue = sidebarQueue.then(
    () =>
      new Promise<void>((resolve) => {
        if (
          !document.startViewTransition ||
          window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ) {
          go(); // older browsers, or reduced motion: go without the animation
          resolve();
          return;
        }
        ensureSidebarDissolveStyle();
        const root = document.documentElement;
        root.style.setProperty("--sidebar-dissolve-ms", `${durationMs}ms`);
        root.setAttribute("data-sidebar-dissolve", "");
        // flushSync makes React show the new page immediately, so it can be faded in
        const transition = document.startViewTransition(() => flushSync(go));
        transition.finished.finally(() => {
          root.removeAttribute("data-sidebar-dissolve");
          root.style.removeProperty("--sidebar-dissolve-ms");
          resolve();
        });
      }),
  );
};

// The icon is used as a stencil, so it takes the text colour of its parent
// (purple when the tab is active, grey when it is not)
const MaskIcon = ({
  src,
  className = "",
}: {
  src: string;
  className?: string;
}) => (
  <span
    aria-hidden="true"
    className={`block bg-current ${className}`}
    style={{
      WebkitMaskImage: `url("${src}")`,
      maskImage: `url("${src}")`,
      WebkitMaskRepeat: "no-repeat",
      maskRepeat: "no-repeat",
      WebkitMaskPosition: "center",
      maskPosition: "center",
      WebkitMaskSize: "contain",
      maskSize: "contain",
    }}
  />
);

// Navigation for the app pages. App.tsx (through AppLayout) shows it on every
// page of the app:
//  - below 900px (phones and tablets): a bar fixed to the bottom of the screen
//  - 900px and up (desktop): a sidebar on the left
const Footer = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  // Tab click: fade to the next page. Ctrl/Cmd/Shift/Alt clicks (open in a new
  // tab) and clicks on the tab you are already on are left alone.
  const handleTabClick = (
    e: MouseEvent<HTMLAnchorElement>,
    to: string,
    durationMs: number,
  ) => {
    if (
      e.button !== 0 ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey ||
      pathname === to
    ) {
      return;
    }
    e.preventDefault();
    goWithDissolve(() => navigate(to), durationMs);
  };

  return (
    <>
      {/* ------------------------------ Desktop sidebar ------------------------------ */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[232px] flex-col overflow-y-auto bg-white px-6 pt-[52px] pb-8 min-[900px]:flex">
        <img src={kuda} alt="Kuda" className="w-[117px]" />

        <nav aria-label="Main" className="mt-[59px] flex flex-col gap-2.5">
          {TABS.map(({ to, label, icon }) => (
            <NavLink
              key={to}
              to={to}
              // Desktop tabs fade to the next page (Dissolve · Ease out · 180ms)
              onClick={(e) => handleTabClick(e, to, SIDEBAR_DISSOLVE_MS)}
              className={({ isActive }) =>
                `flex h-[52px] items-center gap-4 rounded-xl px-[18px] text-[14px] ${
                  isActive
                    ? "bg-[#F6F3F8] font-semibold text-[#522A68]"
                    : "font-medium text-[#756C7E] hover:bg-[#F6F3F8]/60"
                }`
              }
            >
              <MaskIcon src={icon} className="size-5 shrink-0" />
              {label}
            </NavLink>
          ))}
        </nav>

        {/* Bottom of the sidebar: demo wallet note and the person */}
        <div className="mt-auto pt-10">
          <div className="rounded-2xl bg-[#F6F3F8] px-3.5 py-3.5">
            <p className="text-[13px] font-semibold text-[#522A68]">
              Demo wallet
            </p>
            <p className="mt-1.5 text-[11px] text-[#756C7E]">
              Explore with sample funds.
            </p>
          </div>

          <p className="mt-[18px] text-[14px] font-semibold text-[#21162D]">
            Amara Okafor
          </p>
          <p className="mt-1 flex items-center gap-1 text-[11px] text-[#756C7E]">
            Personal account <span aria-hidden="true">·</span>
            <button
              type="button"
              // TODO: lock the wallet for real, then go to your lock / sign-in screen
              onClick={() => navigate("/")}
              className="flex cursor-pointer items-center gap-1 hover:text-[#522A68]"
            >
              Lock
              <GoArrowUpRight aria-hidden="true" />
            </button>
          </p>
        </div>
      </aside>

      {/* ------------------------- Bottom bar (mobile + tablet) ------------------------- */}
      <footer className="fixed inset-x-0 bottom-0 z-50 border-t border-[#EDE9F1] bg-white pb-[env(safe-area-inset-bottom)] min-[900px]:hidden">
        <nav
          aria-label="Main"
          className="mx-auto flex w-full max-w-[520px] items-center justify-around px-2"
        >
          {TABS.map(({ to, label, icon }) => (
            <NavLink
              key={to}
              to={to}
              // Mobile tabs fade to the next page (Dissolve · Ease out · 200ms)
              onClick={(e) => handleTabClick(e, to, MOBILE_DISSOLVE_MS)}
              className="flex flex-1 items-center justify-center py-2"
            >
              {({ isActive }) => (
                // Active tab: soft purple box around the icon and label, with the
                // icon and a bold label in purple. Other tabs stay grey.
                <span
                  className={`flex min-w-[76px] flex-col items-center gap-1 rounded-2xl px-4 py-2 ${
                    isActive ? "bg-[#F6F3F8] text-[#522A68]" : "text-[#756C7E]"
                  }`}
                >
                  <MaskIcon src={icon} className="size-6" />

                  <span
                    className={`text-[11px] ${
                      isActive ? "font-bold" : "font-semibold"
                    }`}
                  >
                    {label}
                  </span>
                </span>
              )}
            </NavLink>
          ))}
        </nav>
      </footer>
    </>
  );
};

export default Footer;
