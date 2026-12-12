
import crypto from "crypto";

// Generate a cryptographically secure 6-digit OTP
export const generateOTP = () => {
  return crypto.randomInt(100000, 1000000).toString();
};

// Hash OTP before storing it in MongoDB

export const hashOTP = (otp) => {
  return crypto
    .createHmac("sha256", process.env.PASSWORD_RESET_SECRET)
    .update(otp)
    .digest("hex");
};


export const compareHash = (a, b) => {
  const first = Buffer.from(a, "hex");
  const second = Buffer.from(b, "hex");

  return (
    first.length === second.length &&
    crypto.timingSafeEqual(first, second)
  );
};



// Generate a secure reset token after OTP verification
export const generateResetToken = () => {
  return crypto.randomBytes(32).toString("hex");
};

// Hash reset token before storing it
export const hashResetToken = (token) => {
  return crypto
    .createHash("sha256")
    .update(token)
    .digest("hex");
};
