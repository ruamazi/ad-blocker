# Ad Blocker DNS Server

A lightweight DNS server built with TypeScript and Bun that blocks ads and trackers by sinkholing known malicious domains.

## Features

- **DNS-based ad blocking** - Blocks ads at the DNS level for all devices on your network
- **Automatic blocklist updates** - Refreshes the blocklist every 24 hours from StevenBlack's hosts file
- **Lightweight** - Built with Bun for fast startup and low memory usage
- **Type-safe** - Fully written in TypeScript
- **Easy setup** - Simple configuration and deployment

## How It Works

The server acts as a DNS proxy:

1. Intercepts DNS queries on port 53
2. Checks if the requested domain is in the blocklist
3. If blocked: Returns `0.0.0.0` (sinkhole)  
4. If allowed: Forwards to upstream DNS (Google DNS 8.8.8.8) and returns the real response

## Prerequisites

- [Bun](https://bun.sh) installed on your system
- Root/admin privileges (to bind to port 53)

## Installation

```bash
# Clone or navigate to the project
cd ad-blocker

# Install dependencies
bun install
```

## Usage

### Start the server

```bash
# Run directly with Bun
bun run index.ts

# Or build and run
bun build index.ts --outdir ./dist
bun run ./dist/index.js
```

The server will:
1. Download the latest blocklist from StevenBlack's hosts repository
2. Start listening on UDP port 53
3. Log all blocked domains to the console

### Configure your device to use the DNS server

**On your local machine:**
```bash
# macOS/Linux - temporarily (resets after reboot)
sudo networksetup -setdnsservers Wi-Fi 127.0.0.1

# Linux - edit /etc/resolv.conf
nameserver 127.0.0.1
```

**On your router:**
Set your router's DNS server to the IP address of the machine running this DNS server.

## Configuration

Edit the constants in `index.ts`:

```typescript
const PORT = 53;                                    // DNS server port
const UPSTREAM_DNS = "8.8.8.8";                    // Upstream DNS server
const UPSTREAM_PORT = 53;                          // Upstream DNS port
const BLOCKLIST_URL = "https://raw.githubusercontent.com/StevenBlack/hosts/master/hosts";
const BLOCKLIST_REFRESH_INTERVAL = 24 * 60 * 60 * 1000; // 24 hours
const SINKHOLE_IP = "0.0.0.0";                     // IP to return for blocked domains
const DNS_TTL = 600;                               // Time-to-live for DNS responses
```

## Project Structure

```
ad-blocker/
├── index.ts              # Main server code
├── blocked-domains.ts    # Custom blocked domains list
├── package.json          # Dependencies
├── tsconfig.json         # TypeScript configuration
├── bun.lock              # Bun lockfile
└── README.md             # This file
```

## API

### Main Functions

#### `loadBlocklist(): Promise<void>`
Downloads and parses the blocklist from the configured URL. Domains are stored in lowercase for case-insensitive matching.

#### `forwardQuery(queryBuffer: Buffer, rinfo: dgram.RemoteInfo): void`
Forwards allowed DNS queries to the upstream DNS server and relays the response back to the client.

#### `loadCustomDomains(): void`
Loads custom blocked domains from `blocked-domains.ts` into the blocklist. Called automatically after loading the main blocklist.

### Events

The server emits the following events:

- **`listening`** - Server started and listening on port 53
- **`message`** - Received a DNS query
- **`error`** - Server error occurred

## Blocklist

By default, the server uses [StevenBlack's hosts file](https://github.com/StevenBlack/hosts), which combines multiple reputable blocklists including:

- AdGuard
- EasyList
- EasyPrivacy
- Fanboy's lists
- And many more

You can customize the blocklist by changing the `BLOCKLIST_URL` constant.

## Development

### Type Checking

```bash
bun run tsc --noEmit
```

### Adding Custom Blocked Domains

The easiest way to add custom domains is by editing the `blocked-domains.ts` file:

```typescript
// blocked-domains.ts
export const customBlockedDomains: string[] = [
  "identify.hotjar.com",
  "scripts.hotjar.com",
  "api.tracker.com",
  "ads.analytics.com",
  // Add more domains here as needed
];
```

**To add new domains:**
1. Open `blocked-domains.ts`
2. Add your domains to the `customBlockedDomains` array
3. Save the file
4. Restart the server (or wait for the next auto-refresh in 24 hours)

Domains are automatically loaded at startup and during every blocklist refresh cycle. All domains are stored in lowercase for case-insensitive matching.

**Note:** You don't need to modify `index.ts` at all - just keep your custom domains in `blocked-domains.ts` and the server will handle the rest!

## Troubleshooting

### Permission Denied on Port 53

Port 53 requires root/admin privileges:

```bash
# macOS/Linux
sudo bun run index.ts

# Or use a higher port (requires client configuration)
const PORT = 5353; // Change in index.ts
```

### Blocklist Not Loading

Check your internet connection and verify the `BLOCKLIST_URL` is accessible:

```bash
curl -I https://raw.githubusercontent.com/StevenBlack/hosts/master/hosts
```

### DNS Queries Timing Out

Ensure the server is running and your device's DNS settings point to the correct IP address:

```bash
# Test DNS resolution
dig @127.0.0.1 google.com
```

## Security Considerations

- This server does not support DNS-over-HTTPS (DoH) or DNS-over-TLS (DoT) yet
- Consider running behind a firewall and only exposing to your local network
- The blocklist is downloaded over HTTPS but processed in memory only

## License

Private project - modify and use as needed.

## Contributing

Feel free to submit issues or improvements. Some ideas:

- Add DNS-over-HTTPS support
- Implement caching for DNS responses
- Add web dashboard for statistics
- Support custom allowlists
- Add IPv6 support

## Acknowledgments

- [StevenBlack/hosts](https://github.com/StevenBlack/hosts) - The blocklist source
- [dns-packet](https://github.com/mafintosh/dns-packet) - DNS packet encoding/decoding
- [Bun](https://bun.sh) - Fast JavaScript runtime
