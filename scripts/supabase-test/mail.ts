import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { listen } from "./local";

// Receive messages from the real Auth mailer for this test's two addresses.
// There is no relay, disk storage, browser inbox or outbound mail connection.
export async function mailbox(addresses: string[]) {
  const tokens = new Map<string, string>();
  const server = createServer(socket => {
    let lineBuffer = "", recipient = "", data = false, mail = "";
    socket.setEncoding("utf8").setTimeout(10000, () => socket.destroy());
    socket.on("error", () => socket.destroy());
    socket.write("220 localhost ESMTP\r\n");
    socket.on("data", chunk => {
      lineBuffer += chunk;
      if (lineBuffer.length + mail.length > 65536) return socket.destroy();
      while (lineBuffer.includes("\r\n")) {
        const end = lineBuffer.indexOf("\r\n");
        const line = lineBuffer.slice(0, end);
        lineBuffer = lineBuffer.slice(end + 2);
        if (data) {
          if (line !== ".") { mail += line + "\n"; continue; }
          const body = mail.slice(mail.indexOf("\n\n") + 2);
          const decoded = /content-transfer-encoding: base64/i.test(mail)
            ? Buffer.from(body, "base64").toString("utf8")
            : /content-transfer-encoding: quoted-printable/i.test(mail)
              ? body.replace(/=\n/g, "").replace(/=([0-9A-F]{2})/gi, (_, pair: string) => String.fromCharCode(parseInt(pair, 16)))
              : body;
          const token = decoded.match(/<p>(\d{6})<\/p>/)?.[1] ??
            decoded.match(/href="([^"]+)"/i)?.[1]?.replaceAll("&amp;", "&");
          if (token) tokens.set(recipient, token);
          socket.write(token ? "250 accepted\r\n" : "550 missing confirmation code\r\n");
          mail = recipient = "";
          data = false;
        } else if (/^(EHLO|HELO|MAIL FROM:|RSET|NOOP)/i.test(line)) {
          socket.write("250 localhost\r\n");
        } else if (/^RCPT TO:/i.test(line)) {
          const address = line.match(/<([^>]+)>/)?.[1] ?? "";
          recipient = addresses.includes(address) ? address : "";
          socket.write(recipient ? "250 recipient\r\n" : "550 test recipients only\r\n");
        } else if (line === "DATA" && recipient) {
          data = true;
          socket.write("354 send message\r\n");
        } else if (line === "QUIT") { socket.end("221 bye\r\n"); return; }
        else socket.write("502 unsupported\r\n");
      }
    });
  });
  const port = await listen(server);
  return {
    port,
    async code(address: string) {
      for (let i = 0; i < 50; i++) {
        const code = tokens.get(address);
        if (code) { tokens.delete(address); return code; }
        await delay(100);
      }
      throw new Error("No confirmation email received from the local Supabase Auth mailer");
    },
    close() { server.close(); tokens.clear(); },
  };
}
