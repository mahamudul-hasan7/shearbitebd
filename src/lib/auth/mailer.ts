import net from "node:net";
import tls from "node:tls";
import { ApiError } from "@/lib/api";

export type EmailOtpPurpose = "REGISTER" | "PASSWORD_RESET" | "VERIFY_EMAIL";
export type EmailProvider = "resend" | "smtp" | "none";

export interface SendMailPayload {
  to: string;
  subject: string;
  html: string;
  text: string;
}

function envTrim(key: string): string {
  return process.env[key]?.trim() ?? "";
}

export function getEmailDeliveryProvider(): EmailProvider {
  if (envTrim("RESEND_API_KEY")) return "resend";
  if (envTrim("SMTP_USER") && (process.env.SMTP_PASS ?? "") !== "") return "smtp";
  return "none";
}

export function isEmailDeliveryConfigured(): boolean {
  return getEmailDeliveryProvider() !== "none";
}

function isLoopbackHost(host: string): boolean {
  return host === "127.0.0.1" || host === "::1" || host === "localhost";
}

function encodeMimeSubject(subject: string): string {
  return `=?UTF-8?B?${Buffer.from(subject, "utf8").toString("base64")}?=`;
}

function dotStuffSmtp(raw: string): string {
  return raw.replace(/\r?\n/g, "\r\n").replace(/^\./gm, "..");
}

function extractAddress(from: string): string {
  const match = /<([^>]+)>/.exec(from);
  return (match?.[1] ?? from).trim();
}

async function sendViaResend(payload: SendMailPayload): Promise<void> {
  const apiKey = envTrim("RESEND_API_KEY");
  const from = envTrim("RESEND_FROM") || envTrim("SMTP_FROM") || "ShareBite BD <onboarding@resend.dev>";
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from, to: [payload.to], subject: payload.subject, html: payload.html, text: payload.text }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    throw new ApiError(502, "ইমেইল পাঠানো যায়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।");
  }
}

class SmtpClient {
  private socket: net.Socket | tls.TLSSocket;
  private buffer = "";
  private waiter: { resolve: (line: string) => void; reject: (err: Error) => void } | null = null;
  private closedError: Error | null = null;

  constructor(socket: net.Socket | tls.TLSSocket) {
    this.socket = socket;
    this.attachListeners(socket);
  }

  private attachListeners(sock: net.Socket | tls.TLSSocket) {
    sock.setEncoding("utf8");
    sock.on("data", (chunk: string) => {
      this.buffer += chunk;
      this.flushWaiter();
    });
    sock.on("error", (error: Error) => {
      this.closedError = error;
      this.waiter?.reject(error);
      this.waiter = null;
    });
    sock.on("close", () => {
      if (!this.closedError) this.closedError = new Error("SMTP connection closed unexpectedly");
      this.waiter?.reject(this.closedError);
      this.waiter = null;
    });
  }

  private flushWaiter() {
    if (!this.waiter) return;
    const lines = this.buffer.split(/\r?\n/);
    if (lines.length < 2) return;
    let total = 0;
    for (let i = 0; i < lines.length - 1; i++) {
      total += lines[i].length + (this.buffer[total + lines[i].length] === "\r" ? 2 : 1);
      const match = /^(\d{3})([ -])/.exec(lines[i]);
      if (match && match[2] === " ") {
        const message = lines.slice(0, i + 1).join("\n");
        this.buffer = this.buffer.slice(total);
        const resolve = this.waiter.resolve;
        this.waiter = null;
        resolve(message);
        return;
      }
    }
  }

  readResponse(): Promise<{ code: number; text: string }> {
    return new Promise<{ code: number; text: string }>((resolve, reject) => {
      if (this.closedError) {
        reject(this.closedError);
        return;
      }
      this.waiter = {
        resolve: (raw) => resolve({ code: Number(raw.slice(0, 3)), text: raw }),
        reject,
      };
      this.flushWaiter();
    });
  }

  async command(cmd: string, expectedCodes: number[]): Promise<{ code: number; text: string }> {
    this.socket.write(`${cmd}\r\n`);
    const res = await this.readResponse();
    if (!expectedCodes.includes(res.code)) {
      throw new Error(`SMTP error ${res.code}: ${res.text}`);
    }
    return res;
  }

  async upgradeStartTls(host: string): Promise<void> {
    this.socket.removeAllListeners();
    const upgraded = await new Promise<tls.TLSSocket>((resolve, reject) => {
      const tlsSock = tls.connect(
        { socket: this.socket as net.Socket, servername: host, rejectUnauthorized: true },
        () => resolve(tlsSock),
      );
      tlsSock.once("error", reject);
    });
    this.socket = upgraded;
    this.buffer = "";
    this.attachListeners(upgraded);
  }

  close() {
    this.socket.destroy();
  }
}

async function sendViaSmtp(payload: SendMailPayload): Promise<void> {
  const host = envTrim("SMTP_HOST") || "smtp.gmail.com";
  const portRaw = Number(envTrim("SMTP_PORT") || "465");
  const port = Number.isInteger(portRaw) && portRaw > 0 ? portRaw : 465;
  const user = envTrim("SMTP_USER");
  const pass = process.env.SMTP_PASS ?? "";
  const from = envTrim("SMTP_FROM") || user;
  const fromAddress = extractAddress(from);
  const insecureLocal = envTrim("SMTP_SECURE") === "false" && isLoopbackHost(host);
  const implicitTls = !insecureLocal && (port === 465 || envTrim("SMTP_SECURE") === "true");

  const socket = await new Promise<net.Socket | tls.TLSSocket>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("SMTP connect timeout")), 12_000);
    const onReady = (sock: net.Socket | tls.TLSSocket) => {
      clearTimeout(timer);
      resolve(sock);
    };
    const sock = implicitTls
      ? tls.connect({ host, port, servername: host, rejectUnauthorized: true }, () => onReady(sock))
      : net.connect({ host, port }, () => onReady(sock));
    sock.setTimeout(15_000, () => sock.destroy(new Error("SMTP timeout")));
    sock.once("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });

  const client = new SmtpClient(socket);
  try {
    const greeting = await client.readResponse();
    if (greeting.code !== 220) throw new Error(`Unexpected SMTP greeting ${greeting.code}`);

    const ehlo = await client.command("EHLO sharebite.local", [250]);
    if (!implicitTls && !insecureLocal) {
      if (!/STARTTLS/i.test(ehlo.text)) {
        throw new Error("Remote SMTP server does not support STARTTLS");
      }
      await client.command("STARTTLS", [220]);
      await client.upgradeStartTls(host);
      await client.command("EHLO sharebite.local", [250]);
    }

    const authToken = Buffer.from(`\0${user}\0${pass}`, "utf8").toString("base64");
    await client.command(`AUTH PLAIN ${authToken}`, [235]);
    await client.command(`MAIL FROM:<${fromAddress}>`, [250]);
    await client.command(`RCPT TO:<${payload.to}>`, [250, 251]);
    await client.command("DATA", [354]);

    const boundary = `sb_${Date.now().toString(36)}`;
    const mime = [
      `From: ${from}`,
      `To: <${payload.to}>`,
      `Subject: ${encodeMimeSubject(payload.subject)}`,
      `Date: ${new Date().toUTCString()}`,
      `MIME-Version: 1.0`,
      `Content-Type: multipart/alternative; boundary="${boundary}"`,
      ``,
      `--${boundary}`,
      `Content-Type: text/plain; charset=UTF-8`,
      `Content-Transfer-Encoding: base64`,
      ``,
      Buffer.from(payload.text, "utf8").toString("base64"),
      `--${boundary}`,
      `Content-Type: text/html; charset=UTF-8`,
      `Content-Transfer-Encoding: base64`,
      ``,
      Buffer.from(payload.html, "utf8").toString("base64"),
      `--${boundary}--`,
      ``,
    ].join("\r\n");

    await client.command(`${dotStuffSmtp(mime)}\r\n.`, [250]);
    await client.command("QUIT", [221]).catch(() => undefined);
  } catch (error) {
    throw new ApiError(502, error instanceof Error ? "ইমেইল পাঠানো যায়নি। SMTP কনফিগারেশন পরীক্ষা করুন।" : "ইমেইল পাঠানো যায়নি।");
  } finally {
    client.close();
  }
}

export async function sendOtpEmail({
  to,
  code,
  purpose,
}: {
  to: string;
  code: string;
  purpose: EmailOtpPurpose;
}): Promise<void> {
  const heading =
    purpose === "PASSWORD_RESET"
      ? "ShareBite BD পাসওয়ার্ড রিসেট কোড"
      : purpose === "VERIFY_EMAIL"
        ? "ShareBite BD ইমেইল যাচাই কোড"
        : "ShareBite BD নিবন্ধন যাচাই কোড";
  const subject = `${heading}: ${code}`;
  const intro =
    purpose === "PASSWORD_RESET"
      ? "আপনার অ্যাকাউন্টের পাসওয়ার্ড রিসেট করতে নিচের ৬ ডিজিটের কোডটি ব্যবহার করুন।"
      : "আপনার Gmail / ইমেইল ঠিকানা যাচাই করতে নিচের ৬ ডিজিটের কোডটি লিখুন।";
  const text = `${heading}\n\n${intro}\n\nVerification Code: ${code}\n\nএই কোডটির মেয়াদ ১০ মিনিট। আপনি অনুরোধ না করে থাকলে ইমেইলটি উপেক্ষা করুন।`;
  const html = `
  <div style="font-family:'Segoe UI',Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;background:#f4fbf7;border-radius:16px;border:1px solid #ccead9;color:#0f2e22;">
    <div style="font-size:18px;font-weight:800;color:#065f46;margin-bottom:8px;">ShareBite BD</div>
    <h1 style="font-size:20px;margin:0 0 12px;color:#022c22;">${heading}</h1>
    <p style="font-size:14px;line-height:1.65;margin:0 0 18px;color:#335346;">${intro}</p>
    <div style="background:#ffffff;border:1px dashed #059669;border-radius:12px;padding:18px;text-align:center;margin-bottom:18px;">
      <span style="font-size:32px;font-weight:800;letter-spacing:8px;color:#047857;font-family:monospace;">${code}</span>
    </div>
    <p style="font-size:12px;color:#527164;margin:0;">এই কোডটি <strong>১০ মিনিট</strong> পর্যন্ত কার্যকর থাকবে। কোডটি কারও সাথে শেয়ার করবেন না।</p>
  </div>`.trim();

  const provider = getEmailDeliveryProvider();
  if (provider === "resend") {
    await sendViaResend({ to, subject, html, text });
    return;
  }
  if (provider === "smtp") {
    await sendViaSmtp({ to, subject, html, text });
    return;
  }
  throw new ApiError(503, "ইমেইল পাঠানো সেটআপ করা নেই (SMTP বা Resend কনফিগার করুন)।");
}

export async function sendSecurityAlertEmail({
  to,
  event,
  userAgent,
}: {
  to: string;
  event: "PASSWORD_CHANGED" | "PASSWORD_RESET";
  userAgent?: string;
}): Promise<void> {
  const provider = getEmailDeliveryProvider();
  if (provider === "none") return;

  const heading =
    event === "PASSWORD_RESET"
      ? "ShareBite BD পাসওয়ার্ড রিসেট সম্পন্ন হয়েছে"
      : "ShareBite BD পাসওয়ার্ড পরিবর্তন করা হয়েছে";
  const subject = heading;
  const deviceLine = userAgent ? userAgent.slice(0, 120) : "Unknown browser";
  const when = new Date().toLocaleString("en-BD", { timeZone: "Asia/Dhaka" });
  const text = `${heading}\n\nসময়: ${when} (Asia/Dhaka)\nডিভাইস: ${deviceLine}\n\nনিরাপত্তার জন্য অন্য সব ডিভাইসের সেশন বন্ধ করা হয়েছে। আপনি এই পরিবর্তন না করে থাকলে দ্রুত পাসওয়ার্ড রিসেট করুন অথবা অ্যাডমিনের সাথে যোগাযোগ করুন।`;
  const html = `
  <div style="font-family:'Segoe UI',Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;background:#f4fbf7;border-radius:16px;border:1px solid #ccead9;color:#0f2e22;">
    <div style="font-size:18px;font-weight:800;color:#065f46;margin-bottom:8px;">ShareBite BD</div>
    <h1 style="font-size:18px;margin:0 0 12px;color:#022c22;">${heading}</h1>
    <p style="font-size:14px;line-height:1.65;margin:0 0 12px;color:#335346;">
      <strong>সময়:</strong> ${when} (Asia/Dhaka)<br/>
      <strong>ডিভাইস:</strong> ${deviceLine.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")}
    </p>
    <p style="font-size:13px;line-height:1.6;color:#527164;margin:0;">নিরাপত্তার জন্য অন্য সব ডিভাইস থেকে লগআউট করা হয়েছে। আপনি এই পরিবর্তন না করে থাকলে দ্রুত পাসওয়ার্ড রিসেট করুন।</p>
  </div>`.trim();

  if (provider === "resend") {
    await sendViaResend({ to, subject, html, text });
    return;
  }
  await sendViaSmtp({ to, subject, html, text });
}
