const SITE = "https://kalimbook.arnabxd.me";
const SCREENSHOTS = "https://raw.githubusercontent.com/ArnabXD/kalimbook/main/docs";

// Only for a real build, so that the dev server does not use up GitHub's hourly limit.
const building = process.env.ELEVENTY_RUN_MODE === "build";

// AltStore and SideStore read this address to install and update the app. Never move it.
export const data = { permalink: building ? "altstore.json" : false };

export async function render() {
  if (!building) return "";

  const token = process.env.GITHUB_TOKEN;
  const response = await fetch("https://api.github.com/repos/ArnabXD/kalimbook/releases", {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) throw new Error(`GitHub releases: ${response.status}`);

  // Newest first, which is how AltStore finds the latest version.
  const versions = (await response.json()).flatMap((release) => {
    const ipa = release.assets.find((asset) => asset.name.endsWith("-unsigned.ipa"));
    if (!ipa || release.draft || release.prerelease) return [];
    return {
      version: release.tag_name.slice(1),
      buildVersion: "1",
      date: release.published_at,
      downloadURL: ipa.browser_download_url,
      size: ipa.size,
      minOSVersion: "16.4",
    };
  });
  if (!versions.length) throw new Error("No release has an IPA");

  return JSON.stringify(
    {
      name: "Kalimbook",
      subtitle: "Kalimba tabs and a tuner",
      iconURL: `${SITE}/img/icon.png`,
      website: SITE,
      tintColor: "#9A4D12",
      apps: [
        {
          name: "Kalimbook",
          bundleIdentifier: "me.arnabxd.kalimbook",
          developerName: "ArnabXD",
          subtitle: "Kalimba tabs and a tuner",
          localizedDescription:
            "Kalimba tabs that scroll while you play, notes that fall onto the tines so you can play along, and a tuner that tells you which way to tap. There are no ads and you don't sign up.",
          iconURL: `${SITE}/img/icon.png`,
          tintColor: "#9A4D12",
          category: "entertainment",
          screenshots: ["song", "keys", "tuner"].map((name) => ({
            imageURL: `${SCREENSHOTS}/${name}.png`,
            width: 600,
            height: 1304,
          })),
          versions,
          // AltStore refuses to install the app if this does not match the IPA.
          appPermissions: {
            entitlements: [],
            privacy: {
              NSMicrophoneUsageDescription:
                "Kalimbook listens to your instrument to show its pitch while the tuner is open.",
            },
          },
        },
      ],
      news: [],
    },
    null,
    2,
  );
}
