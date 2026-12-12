import crypto from "crypto";
import jwt from "jsonwebtoken";
import { User } from "../models/user.model.js";
import { RefreshToken } from "../models/refreshToken.model.js";
import {
  createRefreshToken,
  hashRefreshToken,
  accessCookieOptions,
  refreshCookieOptions,
} from "../services/refreshToken.service.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import {OAuth2Client} from "google-auth-library"
import { PasswordReset } from "../models/passwordReset.model.js";
import { compareHash, generateOTP, generateResetToken, hashOTP, hashResetToken } from "../utils/passwordReset.js";
import { sendEmail } from "../services/mail.service.js";

const issueTokens = async (user, res, familyId) => {
  const accessToken = await user.generateToken();
  const refresh = await createRefreshToken(user._id, familyId);

  res.cookie("accessToken", accessToken, {
    ...accessCookieOptions(),
    maxAge: 15 * 60 * 1000,
  });

  res.cookie("refreshToken", refresh.token, refreshCookieOptions());
};

const safeUser = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  photoUrl: user.photoUrl,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
});

const registerUser = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;

  const existing = await User.findOne({ email: email.toLowerCase() });
  if (existing) throw new ApiError(409, "Unable to register with this email");

  const user = await User.create({
    name,
    email: email.toLowerCase(),
    password,
    role: "student",
  });

  await issueTokens(user, res);

  return res.status(201).json(
    new ApiResponse(201, { User: safeUser(user) }, "Registration successful")
  );
});

const loginUser = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email: email.toLowerCase() });

  if (!user || !(await user.isPasswordCorrect(password))) {
    throw new ApiError(401, "Invalid email or password");
  }

  if (user.isBlocked) {
    throw new ApiError(403, "Account is blocked");
  }

  await issueTokens(user, res);

  return res.status(200).json(
    new ApiResponse(200, { User: safeUser(user) }, "Login successful")
  );
});

const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

const googleAuth = asyncHandler(async (req, res) => {
  const { credential } = req.body;

  if (!credential) {
    throw new ApiError(400, "Google credential is required");
  }

  // 1. Verify Google ID token
  const ticket = await googleClient.verifyIdToken({
    idToken: credential,
    audience: process.env.GOOGLE_CLIENT_ID,
  });

  const payload = ticket.getPayload();

  if (!payload || !payload.sub || !payload.email) {
    throw new ApiError(401, "Invalid Google account");
  }

  if (payload.email_verified !== true) {
    throw new ApiError(401, "Google email is not verified");
  }

  const googleId = payload.sub;
  const email = payload.email.toLowerCase();

  // 2. Find user using Google ID first
  let user = await User.findOne({ googleId });

  // 3. If Google ID is not linked, check existing email
  if (!user) {
    user = await User.findOne({ email });

    if (user) {
      // Prevent linking a different Google account
      if (user.googleId && user.googleId !== googleId) {
        throw new ApiError(
          409,
          "This email is already linked to another Google account"
        );
      }

      // Link Google to existing verified email account
      user.googleId = googleId;

      if (!user.photoUrl && payload.picture) {
        user.photoUrl = payload.picture;
      }

      await user.save();
    } else {
      // 4. Create new student account
      user = await User.create({
        name: payload.name || email.split("@")[0],
        email,
        googleId,
        photoUrl: payload.picture,
        role: "student",
      });
    }
  }

  // 5. Check blocked account
  if (user.isBlocked) {
    throw new ApiError(403, "Account is blocked");
  }

  // 6. Reuse existing authentication system
  await issueTokens(user, res);

  return res.status(200).json(
    new ApiResponse(
      200,
      { User: safeUser(user) },
      "Google login successful"
    )
  );
});


const refreshSession = asyncHandler(async (req, res) => {
  const rawToken = req.cookies?.refreshToken;

  if (!rawToken) {
    throw new ApiError(401, "Refresh token required");
  }

  const tokenHash = hashRefreshToken(rawToken);
  const current = await RefreshToken.findOne({ tokenHash });

  if (!current) {
    throw new ApiError(401, "Invalid refresh token");
  }

  // Reuse of a rotated token revokes the affected session family.
  if (current.revokedAt) {
    await RefreshToken.updateMany(
      { familyId: current.familyId, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );

    throw new ApiError(401, "Session revoked. Please log in again.");
  }

  if (current.expiresAt <= new Date()) {
    throw new ApiError(401, "Refresh token expired");
  }

  const user = await User.findById(current.user);

  if (!user || user.isBlocked) {
    await RefreshToken.updateMany(
      { familyId: current.familyId, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );

    throw new ApiError(401, "Session is no longer valid");
  }

  const next = await createRefreshToken(user._id, current.familyId);

  // Only one request can successfully rotate this token.
  const rotated = await RefreshToken.findOneAndUpdate(
    {
      _id: current._id,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    },
    {
      $set: {
        revokedAt: new Date(),
        replacedBy: next.record._id,
      },
    },
    { returnDocument: "after" }
  );

  if (!rotated) {
    await RefreshToken.deleteOne({ _id: next.record._id });

    await RefreshToken.updateMany(
      { familyId: current.familyId, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );

    throw new ApiError(401, "Refresh token reuse detected");
  }

  res.cookie("accessToken",await user.generateToken(), {
    ...accessCookieOptions(),
    maxAge: 15 * 60 * 1000,
  });

  res.cookie("refreshToken", next.token, refreshCookieOptions());

  return res.status(200).json(
    new ApiResponse(200, { User: safeUser(user) }, "Session refreshed")
  );
});

const loggedOut = asyncHandler(async (req, res) => {
  const rawToken = req.cookies?.refreshToken;

  if (rawToken) {
    const current = await RefreshToken.findOne({
      tokenHash: hashRefreshToken(rawToken),
    });

    if (current) {
      await RefreshToken.updateMany(
        { familyId: current.familyId, revokedAt: null },
        { $set: { revokedAt: new Date() } }
      );
    }
  }

  res.clearCookie("accessToken", accessCookieOptions());
  res.clearCookie("refreshToken", {
    ...refreshCookieOptions(),
    maxAge: undefined,
  });

  return res.status(200).json(
    new ApiResponse(200, {}, "Logged out successfully")
  );
});

const updateUser = asyncHandler(async (req, res) => {
  const { name, email } = req.body;
  const updateData = {};
  if (req.file?.path) {
    const PhotoPath = req.file?.path;

    // if (!PhotoPath) throw new ApiError(400, "Photo is Missing");

    const photo = await uploadOnCloudinary(PhotoPath);

    if (!photo.secure_url)
      throw new ApiError(400, "Error Whlile Uploading FIle on Cloudinary");
    updateData.photoUrl = photo?.secure_url;
  }
  if (name?.trim()) updateData.name = name;
  if (email?.trim()) updateData.email = email;

  const updatedProfile = await User.findByIdAndUpdate(
    req.user?._id,
    updateData,
    { new: true },
  ).select("-__v -updatedAt -createdAt -password");

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        updatedProfile,
        "Profile has been UPdated Successfully",
      ),
    );
});

const enrolledCourses = asyncHandler(async (req, res) => {
  const { userId } = req.params;
  if (!userId) throw new ApiError(400, "No user Id found");

  const userEnrolledCourses = await Course.find({
    enrolledStudents: userId,
  }).populate("instructor", "-__v -updatedAt -createdAt -password");
  if (!userEnrolledCourses.length)
    throw new ApiError(404, "No Courses of USer Found");

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        userEnrolledCourses,
        "My Learning is Successfully Fetched",
      ),
    );
});


const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body;

  if (!email) {
    throw new ApiError(400, "Email is required");
  }

  const genericMessage =
    "If an account exists with this email, an OTP has been sent.";

  const user = await User.findOne({
    email: email.trim().toLowerCase(),
  });

  // Avoid revealing whether an account exists.
  if (!user || user.isBlocked) {
    return res.status(200).json(
      new ApiResponse(200, {}, genericMessage)
    );
  }

  let resetRecord = await PasswordReset.findOne({
    user: user._id,
  });

  // 60-second resend cooldown
  if (
    resetRecord &&
    Date.now() - resetRecord.lastSentAt.getTime() < 60 * 1000
  ) {
    return res.status(200).json(
      new ApiResponse(200, {}, genericMessage)
    );
  }

  const otp = generateOTP();

  const otpHashValue = hashOTP(otp);

  const resetData = {
    otpHash: otpHashValue,
    expiresAt: new Date(Date.now() + 5 * 60 * 1000),
    attempts: 0,
    lastSentAt: new Date(),
    verifiedAt: null,
    resetTokenHash: null,
  };

  if (resetRecord) {
    Object.assign(resetRecord, resetData);
    await resetRecord.save();
  } else {
    resetRecord = await PasswordReset.create({
      user: user._id,
      ...resetData,
    });
  }

  await sendEmail({
    to: user.email,
    subject: "E-Learning - Password Reset OTP",
    html: `
      <h2>Password Reset Request</h2>
      <p>Your OTP is:</p>
      <h1>${otp}</h1>
      <p>This OTP expires in 5 minutes.</p>
      <p>If you did not request this, please ignore this email.</p>
    `,
  });

  return res.status(200).json(
    new ApiResponse(200, {}, genericMessage)
  );
});

const verifyResetOTP = asyncHandler(async (req, res) => {
  const { email, otp } = req.body;

  if (!email || !otp || !/^\d{6}$/.test(otp)) {
    throw new ApiError(400, "Valid email and 6-digit OTP are required");
  }

  const user = await User.findOne({
    email: email.trim().toLowerCase(),
  });

  if (!user || user.isBlocked) {
    throw new ApiError(400, "Invalid or expired OTP");
  }

  const resetRecord = await PasswordReset.findOne({
    user: user._id,
  });

  if (
    !resetRecord ||
    resetRecord.expiresAt <= new Date() ||
    resetRecord.verifiedAt ||
    resetRecord.attempts >= 5
  ) {
    throw new ApiError(400, "Invalid or expired OTP");
  }

  const isValid = compareHash(
    hashOTP(otp),
    resetRecord.otpHash
  );

  if (!isValid) {
    resetRecord.attempts += 1;
    await resetRecord.save();

    throw new ApiError(400, "Invalid or expired OTP");
  }

  const resetToken = generateResetToken();

  resetRecord.verifiedAt = new Date();
  resetRecord.resetTokenHash = hashResetToken(resetToken);

  await resetRecord.save();

  return res.status(200).json(
    new ApiResponse(
      200,
      { resetToken },
      "OTP verified successfully"
    )
  );
});



const resetPassword = asyncHandler(async (req, res) => {
  const { email, resetToken, newPassword } = req.body;

  if (!email || !resetToken || !newPassword) {
    throw new ApiError(400, "All fields are required");
  }

  if (newPassword.length < 8) {
    throw new ApiError(400, "Password must be at least 8 characters");
  }

  const user = await User.findOne({
    email: email.trim().toLowerCase(),
  });

  if (!user || user.isBlocked) {
    throw new ApiError(400, "Invalid or expired reset request");
  }

  const resetRecord = await PasswordReset.findOne({
    user: user._id,
  });

  if (
    !resetRecord ||
    !resetRecord.verifiedAt ||
    !resetRecord.resetTokenHash ||
    resetRecord.expiresAt <= new Date()
  ) {
    throw new ApiError(400, "Invalid or expired reset request");
  }

  const submittedHash = hashResetToken(resetToken);

  if (!compareHash(submittedHash, resetRecord.resetTokenHash)) {
    throw new ApiError(400, "Invalid or expired reset request");
  }

  user.password = newPassword;
  await user.save();

  // Revoke all existing refresh-token sessions
  await RefreshToken.deleteMany({ user: user._id });

  // Make the reset token single-use
  await PasswordReset.deleteOne({ _id: resetRecord._id });

  return res.status(200).json(
    new ApiResponse(200, {}, "Password reset successfully")
  );
});




export {
  registerUser,
  loginUser,
  loggedOut,
  refreshSession,
  updateUser,
  enrolledCourses,
  googleAuth,
  forgotPassword,
  verifyResetOTP,
  resetPassword,
};