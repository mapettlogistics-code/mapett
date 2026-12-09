export const SEALS_TAGS_HOME = "https://mapett.com/collections/seals-tags";

export const sealsTagsCollectionLinks: Record<string, string> = {
  "Bolt Security Seals": "https://mapett.com/collections/bolt-security-seals",
  "Cable Security Seals": "https://mapett.com/collections/cable-security-seals",
  "Metal Security Seals": "https://mapett.com/collections/metal-security-seals",
  "Plastic Security Seals": "https://mapett.com/collections/plastic-security-seals",
};

export const sealsTagsMenuItems = [
  { name: "Bolt Security Seals", href: sealsTagsCollectionLinks["Bolt Security Seals"] },
  { name: "Cable Security Seals", href: sealsTagsCollectionLinks["Cable Security Seals"] },
  { name: "Metal Security Seals", href: sealsTagsCollectionLinks["Metal Security Seals"] },
  { name: "Plastic Security Seals", href: sealsTagsCollectionLinks["Plastic Security Seals"] },
];

export const getAutostoreLink = (name: string) =>
  sealsTagsCollectionLinks[name] ?? SEALS_TAGS_HOME;
