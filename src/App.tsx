import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import OnBoarding from "./components/OnBoarding";
import SignUp from "./components/SignUp";
import SecureWallet from "./components/SecureWallet";
import Welcome from "./components/Welcome";
import SignIn from "./components/SignIn";

// Layout (page + footer)
import AppLayout from "./layout/AppLayout";

// App pages
import Home from "./pages/Home";
import Activity from "./pages/Activitty";
import Explore from "./pages/Explore";
import Security from "./pages/Security";

const App = () => (
  <BrowserRouter>
    <Routes>
      {/* Onboarding flow, in the order of the design (no footer) */}
      <Route path="/" element={<OnBoarding />} />
      <Route path="/signup" element={<SignUp />} />
      <Route path="/signin" element={<SignIn />} />
      <Route path="/secure" element={<SecureWallet />} />
      <Route path="/ready" element={<Welcome />} />

      {/* The app after onboarding: every page here shows the footer */}
      <Route element={<AppLayout />}>
        <Route path="/wallet" element={<Home />} />
        <Route path="/activity" element={<Activity />} />
        <Route path="/explore" element={<Explore />} />
        <Route path="/security" element={<Security />} />
      </Route>

      {/* Any unknown address goes back to the start */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  </BrowserRouter>
);

export default App;
