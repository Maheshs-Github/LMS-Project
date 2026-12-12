
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
} from "@/components/ui/card";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useMutation } from "../hooks/useMutation";
import toast from "react-hot-toast";
import Seo from "@/components/Seo";

export function ForgotPassword() {
  const { mutate } = useMutation();
  const navigate=useNavigate();

  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);

  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [passwordData, setPasswordData] = useState({
    newPassword: "",
    confirmPassword: "",
  });

  // Step 1: Send OTP
  const handleSendOTP = async (e) => {
    e.preventDefault();

    try {
      setLoading(true);

      const res = await mutate({
        url: "user/forgot-password",
        method: "post",
        body: { email },
      });

      toast.success(res.message || "OTP request submitted");

      setStep(2);
    } catch (error) {
      toast.error(error.message || "Unable to send OTP");
    } finally {
      setLoading(false);
    }
  };

  // Step 2: Verify OTP
  const handleVerifyOTP = async (e) => {
    e.preventDefault();

    try {
      setLoading(true);

      const res = await mutate({
        url: "user/verify-reset-otp",
        method: "post",
        body: { email, otp },
      });

      setResetToken(res?.data?.resetToken);

      if (!res?.data?.resetToken) {
        throw new Error("Reset token was not received");
      }

      toast.success("OTP verified successfully");
      setStep(3);
    } catch (error) {
      toast.error(error.message || "Invalid OTP");
    } finally {
      setLoading(false);
    }
  };

  // Step 3: Reset password
  const handleResetPassword = async (e) => {
    e.preventDefault();

    if (passwordData.newPassword !== passwordData.confirmPassword) {
      return toast.error("Passwords do not match");
    }

    try {
      setLoading(true);

      const res = await mutate({
        url: "user/reset-password",
        method: "post",
        body: {
          email,
          resetToken,
          newPassword: passwordData.newPassword,
        },
      });

      toast.success(res.message || "Password reset successfully");

      navigate("/auth");
    } catch (error) {
      toast.error(error.message || "Unable to reset password");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="w-full max-w-md mx-auto">
      <Seo title="Forgot Password" noindex />

      <CardHeader>
        <CardTitle>
          {step === 1 && "Forgot Password?"}
          {step === 2 && "Verify OTP"}
          {step === 3 && "Create New Password"}
        </CardTitle>

        <CardDescription>
          {step === 1 && "Enter your registered email to receive an OTP."}
          {step === 2 && `Enter the OTP sent to ${email}.`}
          {step === 3 && "Choose a strong new password."}
        </CardDescription>
      </CardHeader>

      <CardContent>
        {step === 1 && (
          <form onSubmit={handleSendOTP} className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="mahesh@gmail.com"
                required
              />
            </div>

            <Button disabled={loading} className="w-full">
              {loading ? "Sending..." : "Send OTP"}
            </Button>
          </form>
        )}

        {step === 2 && (
          <form onSubmit={handleVerifyOTP} className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="otp">Six-digit OTP</Label>
              <Input
                id="otp"
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={otp}
                onChange={(e) =>
                  setOtp(e.target.value.replace(/\D/g, ""))
                }
                placeholder="Enter OTP"
                required
              />
            </div>

            <Button disabled={loading || otp.length !== 6} className="w-full">
              {loading ? "Verifying..." : "Verify OTP"}
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={() => setStep(1)}
              disabled={loading}
            >
              Change Email
            </Button>
          </form>
        )}

        {step === 3 && (
          <form onSubmit={handleResetPassword} className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="newPassword">New Password</Label>
              <Input
                id="newPassword"
                type="password"
                value={passwordData.newPassword}
                onChange={(e) =>
                  setPasswordData((prev) => ({
                    ...prev,
                    newPassword: e.target.value,
                  }))
                }
                minLength={8}
                required
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="confirmPassword">Confirm Password</Label>
              <Input
                id="confirmPassword"
                type="password"
                value={passwordData.confirmPassword}
                onChange={(e) =>
                  setPasswordData((prev) => ({
                    ...prev,
                    confirmPassword: e.target.value,
                  }))
                }
                minLength={8}
                required
              />
            </div>

            <Button disabled={loading} className="w-full">
              {loading ? "Resetting..." : "Reset Password"}
            </Button>
          </form>
        )}
      </CardContent>

      <CardFooter>
        <Link to="/login" className="text-sm underline">
          Back to Login
        </Link>
      </CardFooter>
    </Card>
  );
}
