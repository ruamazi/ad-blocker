import dgram from "dgram";
import * as packet from "dns-packet";
import type { DecodedPacket } from "dns-packet";
import axios from "axios";
import { customBlockedDomains } from "./blocked-domains";

// Configuration
const PORT = 53;
const UPSTREAM_DNS = "8.8.8.8"; // Google DNS
const UPSTREAM_PORT = 53;
const BLOCKLIST_URL =
 "https://raw.githubusercontent.com/StevenBlack/hosts/master/hosts";
const BLOCKLIST_REFRESH_INTERVAL = 24 * 60 * 60 * 1000; // 24 hours
const SINKHOLE_IP = "0.0.0.0";
const DNS_TTL = 600;

const server = dgram.createSocket("udp4");
const blockedDomains = new Set<string>();

// 1. Load the Blocklist
async function loadBlocklist(): Promise<void> {
 console.log("Loading blocklist...");
 try {
  const response = await axios.get<string>(BLOCKLIST_URL);
  const lines = response.data.split("\n");

  lines.forEach((line: string) => {
   if (line.startsWith(SINKHOLE_IP)) {
    const parts = line.split(/\s+/); // Split by whitespace
    if (parts.length >= 2 && parts[1]) {
     // Store domains in lowercase for case-insensitive comparison
     blockedDomains.add(parts[1].toLowerCase());
    }
   }
  });
   console.log(`Loaded ${blockedDomains.size} domains from blocklist.`);
  } catch (error) {
   console.error(
    "Failed to load blocklist:",
    error instanceof Error ? error.message : String(error),
   );
  }
}

// 2. Load Custom Blocked Domains
function loadCustomDomains(): void {
  if (customBlockedDomains.length === 0) return;
  
  console.log(`Loading ${customBlockedDomains.length} custom blocked domains...`);
  customBlockedDomains.forEach(domain => {
    blockedDomains.add(domain.toLowerCase());
  });
  console.log(`Loaded ${blockedDomains.size} total domains to block.`);
}

// 3. Function to Forward Allowed Requests
function forwardQuery(queryBuffer: Buffer, rinfo: dgram.RemoteInfo) {
 const client = dgram.createSocket("udp4");

 client.on("message", (upstreamMsg) => {
  // Send the real DNS response back to the user
  server.send(upstreamMsg, rinfo.port, rinfo.address, (err) => {
   if (err) console.error(err);
   client.close();
  });
 });

 // Forward the query to Google DNS (8.8.8.8)
 client.send(queryBuffer, UPSTREAM_PORT, UPSTREAM_DNS, (err) => {
  if (err) {
   console.error(err);
   client.close();
  }
 });
}

// 3. Main Server Logic
server.on("message", (msg, rinfo) => {
 try {
  const request: DecodedPacket = packet.decode(msg);

  // DNS packets can contain multiple questions, but usually just 1
  if (!request.questions || request.questions.length === 0) {
   console.error("No questions in DNS request");
   return;
  }
  // Safe to use non-null assertion since we checked length above
  const question = request.questions[0]!;
  const domain = question.name.toLowerCase();

  if (blockedDomains.has(domain)) {
   console.log(`[BLOCKED] ${domain}`);

   // Create a "Fake" Response (The Sinkhole)
   const response = packet.encode({
    type: "response",
    id: request.id,
    flags: packet.AUTHORITATIVE_ANSWER,
    questions: request.questions,
    answers: [
     {
      type: "A",
      name: domain,
      ttl: DNS_TTL,
      data: SINKHOLE_IP, // Return an invalid IP
     },
    ],
   });

   server.send(response, rinfo.port, rinfo.address, (err) => {
    if (err) console.error("Failed to send blocked response:", err);
   });
  } else {
   // console.log(`[ALLOWED] ${domain}`); // Uncomment to see traffic
   forwardQuery(msg, rinfo);
  }
 } catch (error) {
  console.error("Error processing request:", error);
 }
});

server.on("error", (err) => {
 console.log(`Server error:\n${err.stack}`);
 server.close();
});

server.on("listening", () => {
 const address = server.address();
 console.log(`JS DNS Blocker listening on ${address.address}:${address.port}`);
});

// Start
loadBlocklist().then(() => {
  loadCustomDomains();
});
server.bind(PORT);

// Refresh blocklist periodically
setInterval(() => {
 blockedDomains.clear();
 loadBlocklist().then(() => {
   loadCustomDomains();
 });
}, BLOCKLIST_REFRESH_INTERVAL);
