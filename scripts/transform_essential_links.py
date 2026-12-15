#!/usr/bin/env -S uv run --script
#
# /// script
# requires-python = ">=3.12"
# dependencies = [
#     "tomli>=2.0.1",
# ]
# ///
"""
Transform config/essential_links.toml into two JSON files in data/resources/:

- version_links.json: Apple's per-version articles by platform and major version,
  {"macos": {"27": {"name": "Golden Gate", "enterprise": "https://…", …}}, …}.
  The website reads this one.
- essential_links.json: the older layout (titles as keys, plus the general resources),
  kept for existing readers; it is also published to sofafeed.
"""

import json
from pathlib import Path
from typing import Any, Dict, List

import tomli

PLATFORMS = {"macos": "macOS", "ios": "iOS", "tvos": "tvOS", "watchos": "watchOS", "visionos": "visionOS"}
LINK_TYPES = ["enterprise", "updates", "compatibility", "release_notes", "security", "about"]


def normalize(url: str) -> str:
    """One locale for everyone: en-us on support.apple.com, the US pages on apple.com."""
    for a, b in (("https://support.apple.com/en-ca/", "https://support.apple.com/en-us/"),
                 ("https://www.apple.com/ca/", "https://www.apple.com/")):
        if url.startswith(a):
            return b + url[len(a):]
    return url


def version_links(toml_data: Dict[str, Any]) -> Dict[str, Any]:
    """{platform: {major: {name?, link type: url}}}, majors newest first."""
    out: Dict[str, Any] = {}
    for key in PLATFORMS:
        majors = toml_data.get(key) or {}
        rows = {}
        for major in sorted(majors, key=lambda m: int(m) if str(m).isdigit() else -1, reverse=True):
            entry = majors[major] or {}
            row = {"name": entry["name"]} if entry.get("name") else {}
            for t in LINK_TYPES:
                for k in (t, f"{t}_ipados"):
                    if isinstance(entry.get(k), str) and entry[k].startswith("https://"):
                        row[k] = normalize(entry[k])
            rows[str(major)] = row
        if rows:
            out[key] = rows
    return out


def titles(key: str, major: str, row: Dict[str, str]) -> Dict[str, str]:
    """The older layout's title -> url for one version."""
    label = PLATFORMS[key]
    if key == "macos":
        os_name = f"macOS {row['name']} {major}" if row.get("name") else f"macOS {major}"
    elif key == "ios":
        os_name = f"iOS/iPadOS {major}"
    else:
        os_name = f"{label} {major}"
    split = key == "ios" and any(k.endswith("_ipados") for k in row)
    names = {"": f"iOS {major}" if split else os_name, "_ipados": f"iPadOS {major}"}
    out: Dict[str, str] = {}
    for t in LINK_TYPES:
        for suffix, who in names.items():
            url = row.get(t + suffix)
            if not url:
                continue
            out[{
                "enterprise": f"What's new for enterprise in {who}",
                "updates": f"What's new in the updates for {who}",
                "compatibility": f"{who} is compatible with these computers",
                "release_notes": f"What's new in {os_name} (Release Notes)" if key == "ios" else f"{who} Release Notes",
                "security": f"About the security content of {who}",
                "about": f"About {who}",
            }[t]] = url
    return out


def transform_essential_links(toml_data: Dict[str, Any], vl: Dict[str, Any]) -> Dict[str, Any]:
    """The older essential_links.json layout, built from the new TOML."""
    json_structure: Dict[str, Any] = {}

    for key, label in PLATFORMS.items():
        for major, row in (vl.get(key) or {}).items():
            links = titles(key, major, row)
            if not links:
                continue
            if key == "macos":
                vkeys = [(label, row.get("name") or major)]
            elif key == "ios":
                vkeys = [("iOS", f"iOS {major}"), ("iPadOS", f"iPadOS {major}")]
            else:
                vkeys = [(label, f"{label} {major}")]
            for plat, vkey in vkeys:
                p = json_structure.setdefault(plat, {"general": {}, "versions": {}})
                p["versions"][vkey] = links

    for plat in ("iOS", "iPadOS"):
        if plat in json_structure and "Common" in toml_data:
            json_structure[plat]["general"] = {
                "Developer Release Notes": "https://developer.apple.com/documentation/ios-ipados-release-notes"
            }

    # General resources, unchanged from the older converter
    general_resources: List[Dict[str, str]] = []
    if "Common" in toml_data:
        for title, url in toml_data["Common"].items():
            general_resources.append({"title": title, "url": url, "platform": "general"})
    for section in ("Apple Guides", "Apple Training"):
        if section in toml_data and "links" in toml_data[section]:
            for title, url in toml_data[section]["links"].items():
                general_resources.append({"title": title, "url": url, "platform": "general"})
    if "Apple Developer" in toml_data:
        for key, value in toml_data["Apple Developer"].items():
            if key not in ["context", "description"] and isinstance(value, str):
                general_resources.append({"title": key, "url": value, "platform": "general"})
    if "Security" in toml_data:
        for key, value in toml_data["Security"].items():
            if key not in ["context", "description"] and isinstance(value, str):
                title = "macOS Security Compliance Project" if key == "mSCP" else "MITRE ATT&CK for macOS" if key == "Mitre" else key
                general_resources.append({"title": title, "url": value, "platform": "general"})
    if general_resources:
        json_structure["_general_resources"] = general_resources

    return json_structure


def main():
    """Main function to run the transformation"""
    print("🔄 Transforming essential_links.toml to JSON...")

    toml_path = Path("config/essential_links.toml")
    if not toml_path.exists():
        print("❌ Must run from repo root (config/essential_links.toml not found)")
        return 1

    with open(toml_path, "rb") as f:
        toml_data = tomli.load(f)

    vl = version_links(toml_data)
    json_data = transform_essential_links(toml_data, vl)
    if not vl or not json_data:
        print("❌ No data to transform")
        return 1

    output_dir = Path("data/resources")
    output_dir.mkdir(parents=True, exist_ok=True)
    for name, data in (("version_links.json", vl), ("essential_links.json", json_data)):
        with open(output_dir / name, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2, ensure_ascii=False)
        print(f"✅ Saved {output_dir / name}")

    gaps = [f"{PLATFORMS[k]} {m}" for k, rows in vl.items() for m, row in rows.items() if not (set(row) - {"name"})]
    print(f"   📱 Versions: {sum(len(r) for r in vl.values())}" + (f" (no links yet: {', '.join(gaps)})" if gaps else ""))
    print(f"   🔗 General resources: {len(json_data.get('_general_resources', []))}")

    return 0


if __name__ == "__main__":
    exit(main())
