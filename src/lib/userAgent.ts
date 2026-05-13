// Tiny UA parser for the /tracking page. Returns a normalised
// { browser, platform, device } triple so the UI can render icons + short labels
// without pulling in a full UA-parser dependency.

export type ParsedUA = {
  browser: string;   // "Chrome", "Safari", "Firefox", "WhatsApp", ...
  platform: string;  // "iPhone", "Android", "Mac", "Windows", "iPad", "Linux"
  device: "Mobile" | "Tablet" | "Desktop" | "Bot" | "Unknown";
};

export function parseUA(ua: string | null | undefined): ParsedUA {
  if (!ua) return { browser: "Unknown", platform: "Unknown", device: "Unknown" };
  const s = String(ua);

  // Browser (order matters; in-app webviews first, then real browsers).
  let browser = "Browser";
  if (/WhatsApp/i.test(s)) browser = "WhatsApp";
  else if (/Instagram/i.test(s)) browser = "Instagram";
  else if (/\bFBAN|\bFBAV|FB_IAB/i.test(s)) browser = "Facebook";
  else if (/Line\//i.test(s)) browser = "Line";
  else if (/Telegram/i.test(s)) browser = "Telegram";
  else if (/SamsungBrowser/i.test(s)) browser = "Samsung";
  else if (/MiuiBrowser/i.test(s)) browser = "Mi Browser";
  else if (/Edg\//i.test(s)) browser = "Edge";
  else if (/OPR\//i.test(s)) browser = "Opera";
  else if (/Firefox\//i.test(s)) browser = "Firefox";
  else if (/CriOS\//i.test(s)) browser = "Chrome iOS";
  else if (/Chrome\//i.test(s) && !/Edg|OPR/i.test(s)) browser = "Chrome";
  else if (/Safari\//i.test(s) && !/Chrome|CriOS/i.test(s)) browser = "Safari";
  else if (/\bbot|crawler|spider|preview|monitor/i.test(s)) browser = "Bot";

  // Platform.
  let platform = "Unknown";
  if (/iPhone/i.test(s)) platform = "iPhone";
  else if (/iPad/i.test(s)) platform = "iPad";
  else if (/Android/i.test(s)) platform = "Android";
  else if (/Macintosh|Mac OS X/i.test(s)) platform = "Mac";
  else if (/Windows/i.test(s)) platform = "Windows";
  else if (/CrOS/i.test(s)) platform = "ChromeOS";
  else if (/Linux/i.test(s)) platform = "Linux";

  // Device class.
  let device: ParsedUA["device"] = "Unknown";
  if (/\bbot|crawler|spider|preview|monitor|whatsapp|telegram|googlebot|slackbot|facebookexternalhit|twitterbot/i.test(s) && !/WhatsApp\/\d/.test(s)) {
    device = "Bot";
  } else if (/iPad|Tablet/i.test(s) && !/iPhone/i.test(s)) {
    device = "Tablet";
  } else if (/iPhone|Android.*Mobile|Mobile.*Firefox|Mobi/i.test(s)) {
    device = "Mobile";
  } else if (platform !== "Unknown") {
    device = "Desktop";
  }

  return { browser, platform, device };
}
