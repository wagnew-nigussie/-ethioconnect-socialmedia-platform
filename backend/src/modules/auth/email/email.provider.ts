export interface EmailProvider {
  sendVerificationEmail(params: {
    to: string;
    fullName: string;
    verificationUrl: string;
  }): Promise<void>;
  sendPasswordResetEmail(params: {
    to: string;
    fullName: string;
    resetUrl: string;
  }): Promise<void>;
}

export const consoleEmailProvider: EmailProvider = {
  async sendVerificationEmail({ to, fullName, verificationUrl }) {
    console.log("─────────────────────────────────────────────");
    console.log(`[email:verification] To: ${to} (${fullName})`);
    console.log(`[email:verification] Link: ${verificationUrl}`);
    console.log("─────────────────────────────────────────────");
  },
  async sendPasswordResetEmail({ to, fullName, resetUrl }) {
    console.log("─────────────────────────────────────────────");
    console.log(`[email:password-reset] To: ${to} (${fullName})`);
    console.log(`[email:password-reset] Link: ${resetUrl}`);
    console.log("─────────────────────────────────────────────");
  },
};