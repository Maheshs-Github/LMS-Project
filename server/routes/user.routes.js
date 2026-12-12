import { Router } from "express";
import { enrolledCourses, forgotPassword, googleAuth, loggedOut, loginUser, refreshSession, registerUser, resetPassword, updateUser, verifyResetOTP } from "../controllres/user.controller.js";
import { verifiedUser } from "../middlewares/auth.middlewares.js";
import { me } from "../middlewares/me.middlewares.js";
import { upload } from "../middlewares/multer.middlewares.js";
import { productionLoginRateLimiter, productionRegisterRateLimiter, productionRefreshRateLimiter } from "../middlewares/rateLimiter.js";
import { validate } from "../middlewares/validate.middlewares.js";
import { loginSchema, registerSchema, updateUserSchema } from "../validators/auth.schema.js";


const router=Router();

router.post("/login",productionLoginRateLimiter,  validate(loginSchema), loginUser);
router.post("/register", productionRegisterRateLimiter,validate(registerSchema), registerUser);
router.post("/logout",verifiedUser,loggedOut);
router.post("/refresh", productionRefreshRateLimiter, refreshSession);
router.get("/me",verifiedUser,me);
router.patch("/profile",verifiedUser, upload.single("photoUrl") ,validate(updateUserSchema),updateUser)
router.get("/:userId/enrolledCourse",verifiedUser,enrolledCourses)
router.post("/google", googleAuth);
router.post("/forgot-password", forgotPassword);
router.post("/verify-reset-otp", verifyResetOTP);
router.post("/reset-password", resetPassword);


export default router;