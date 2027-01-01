import { Router, type Router as RouterType } from "express";
import * as authController from "./auth.controller.js";
import { authMiddleware } from "../../middlewares/auth.middleware.js";
import { codeCheckLimiter, codeSendLimiter } from "../../middlewares/rateLimit.js";

const router: RouterType = Router();

router.post("/register", authController.register);
// Registro en dos pasos: /register envía el código y estas dos rutas lo confirman o lo reenvían
router.post("/verify-signup/send", codeSendLimiter, authController.resendSignup);
router.post("/verify-signup", codeCheckLimiter, authController.verifySignup);
router.post("/login", authController.login);
router.post("/google", authController.google);
router.get("/google/config", authController.googleConfig);
router.get("/security-config", authController.securityConfig);
router.get("/profile", authMiddleware, authController.getProfile);
router.put("/profile", authMiddleware, authController.updateProfile);

// Códigos para confirmar el correo y el WhatsApp de la cuenta
router.post("/verify-email/send", authMiddleware, codeSendLimiter, authController.sendEmailCode);
router.post("/verify-email", authMiddleware, codeCheckLimiter, authController.verifyEmail);
router.post("/verify-phone/send", authMiddleware, codeSendLimiter, authController.sendPhoneCode);
router.post("/verify-phone", authMiddleware, codeCheckLimiter, authController.verifyPhone);

export default router;
