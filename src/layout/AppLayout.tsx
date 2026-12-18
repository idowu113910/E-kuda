import { useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import Footer from "./Footer";

// A page can change the title in the desktop top bar (the Home page does this
// for its Add money screen) by calling setTitle, and setTitle(null) to go back
// to the title of the page itself.
export type LayoutContext = { setTitle: (title: string | null) => void };

const PAGE_TITLES: Record<string, string> = {
  "/wallet": "Wallet home",
  "/activity": "Activity",
  "/explore": "Explore",
  "/security": "Security",
};

// Wraps every page of the app:
//  - desktop (900px and up): sidebar on the left, a top bar, then the page
//  - mobile and tablet: the page, with the bottom bar under it
const AppLayout = () => {
  const { pathname } = useLocation();
  const [title, setTitle] = useState<string | null>(null);

  return (
    <div className="min-h-dvh bg-white min-[900px]:bg-[#FAF9FC]">
      {/* The sidebar (desktop) and the bottom bar (mobile) */}
      <Footer />

      <div className="min-[900px]:pl-[232px]">
        {/* Top bar (desktop only) */}
        <header className="sticky top-0 z-30 hidden h-[72px] items-center justify-between bg-white px-12 min-[900px]:flex">
          <p className="text-[14px] font-semibold text-[#21162D]">
            {title ?? PAGE_TITLES[pathname] ?? ""}
          </p>

          <p className="flex items-center gap-2 text-[12px] font-medium text-[#2E7D5B]">
            <span
              aria-hidden="true"
              className="size-2 rounded-full bg-[#2E7D5B]"
            />
            Base network
          </p>
        </header>

        {/* The bottom padding stops the bottom bar from covering the end of a page */}
        <div className="pb-24 min-[900px]:pb-0">
          <Outlet context={{ setTitle } satisfies LayoutContext} />
        </div>
      </div>
    </div>
  );
};

export default AppLayout;
