
import "dotenv/config";
import { sendEmail } from "../services/mail.service.js";

try {
  await sendEmail({
    to: process.env.SMTP_USER,
    subject: "E-Learning Email Test",
    html: "<h2>SMTP working successfully!</h2><p>Your LMS email service is ready.</p>",
  });

  console.log("Email sent successfully!");
} catch (error) {
  console.error("Email failed:", error);
}
