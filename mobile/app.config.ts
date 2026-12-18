import type { ConfigContext, ExpoConfig } from "expo/config";

function isLocalHttpApi(apiUrl: string | undefined): boolean {
  if (!apiUrl) return false;

  let hostname: string;
  try {
    const url = new URL(apiUrl);
    if (url.protocol !== "http:") return false;
    hostname = url.hostname.replace(/^\[|\]$/g, "");
  } catch {
    return false;
  }

  if (
    hostname === "localhost" ||
    hostname === "::1" ||
    hostname.endsWith(".local")
  ) {
    return true;
  }

  const octets = hostname.split(".").map(Number);
  if (octets.length !== 4 || octets.some((octet) => !Number.isInteger(octet))) {
    return false;
  }

  const [first, second] = octets;
  return (
    first === 10 ||
    first === 127 ||
    (first === 192 && second === 168) ||
    (first === 172 && second >= 16 && second <= 31)
  );
}

export default ({ config }: ConfigContext): ExpoConfig => {
  const localHttpApi = isLocalHttpApi(process.env.EXPO_PUBLIC_API_URL);
  const infoPlist = { ...config.ios?.infoPlist };
  const plugins = [...(config.plugins ?? [])];

  if (localHttpApi) {
    const existingTransportSecurity = infoPlist.NSAppTransportSecurity;
    infoPlist.NSLocalNetworkUsageDescription =
      "Connect to the Nepal Community Status development API on your local network.";
    infoPlist.NSAppTransportSecurity = {
      ...(typeof existingTransportSecurity === "object" &&
      existingTransportSecurity !== null
        ? existingTransportSecurity
        : {}),
      NSAllowsLocalNetworking: true,
    };
    plugins.push("./plugins/withLocalApiNetwork");
  }

  return {
    ...config,
    name: config.name ?? "Nepal Community Status",
    slug: config.slug ?? "nepal-community-status",
    version: config.version ?? "1.0.0",
    plugins,
    ios: {
      ...config.ios,
      ...(localHttpApi ? { infoPlist } : {}),
    },
  };
};
