import { describe, expect, it } from "vitest";
import { parseBatListing } from "./bat";
import { ListingParseError } from "./types";

const SAMPLE_HTML = `
<!DOCTYPE html>
<html>
<head>
  <title>2007 Porsche 911 Carrera S Coupe 6-Speed</title>
  <script type="application/ld+json">
    {
      "@type": "Vehicle",
      "modelDate": "2007",
      "vehicleIdentificationNumber": "WP0AB29977S730000",
      "color": "Guards Red",
      "vehicleTransmission": "Manual",
      "mileageFromOdometer": { "value": 48000, "unitCode": "SMI" }
    }
  </script>
</head>
<body>
  <h1 class="post-title">2007 Porsche 911 Carrera S Coupe 6-Speed</h1>
  <ul class="listing-essentials">
    <li>VIN: WP0AB29977S730000</li>
    <li>Mileage: 48,000 Miles</li>
    <li>Exterior Color: Guards Red</li>
    <li>Interior Color: Black Leather</li>
    <li>Transmission: 6-Speed Manual</li>
  </ul>
  <div class="post-content">
    <ul>
      <li>Sport Chrono Package</li>
      <li>Sport Exhaust</li>
      <li>Heated Sport Seats</li>
    </ul>
    <img src="https://example.com/photo1.jpg" />
    <img src="https://example.com/photo2.jpg" />
  </div>
</body>
</html>
`;

describe("parseBatListing", () => {
  it("extracts the headline fields from a BaT-style listing", () => {
    const spec = parseBatListing(SAMPLE_HTML, "https://bringatrailer.com/listing/x");

    expect(spec.source).toBe("bat");
    expect(spec.sourceUrl).toBe("https://bringatrailer.com/listing/x");
    expect(spec.year).toBe(2007);
    expect(spec.trim).toBe("Carrera S");
    expect(spec.body).toBe("coupe");
    expect(spec.transmission).toBe("manual");
    expect(spec.mileage).toBe(48000);
    expect(spec.vin).toBe("WP0AB29977S730000");
    expect(spec.exteriorColor).toBe("Guards Red");
    expect(spec.options).toContain("Sport Chrono Package");
    expect(spec.options).toContain("Sport Exhaust");
    expect(spec.photos).toContain("https://example.com/photo1.jpg");
  });

  it("falls back to title parsing when JSON-LD is absent", () => {
    const html = `
      <html><body>
        <h1>2008 Porsche 911 Carrera 4S Cabriolet Tiptronic</h1>
        <ul class="listing-essentials">
          <li>Mileage: 65,000 mi</li>
        </ul>
      </body></html>`;

    const spec = parseBatListing(html, "https://bringatrailer.com/listing/y");

    expect(spec.year).toBe(2008);
    expect(spec.trim).toBe("Carrera 4S");
    expect(spec.body).toBe("cabriolet");
    expect(spec.transmission).toBe("tiptronic");
    expect(spec.mileage).toBe(65000);
  });

  it("prefers more-specific trim matches", () => {
    const html = "<html><body><h1>2007 Porsche 911 Carrera 4S Coupe</h1></body></html>";
    const spec = parseBatListing(html, "https://x");
    expect(spec.trim).toBe("Carrera 4S"); // not "Carrera 4" or "Carrera"
  });

  it("recognizes a GT3", () => {
    const html = "<html><body><h1>2007 Porsche 911 GT3</h1></body></html>";
    const spec = parseBatListing(html, "https://x");
    expect(spec.trim).toBe("GT3");
  });

  it("throws ListingParseError when no title is found", () => {
    const html = "<html><body></body></html>";
    expect(() => parseBatListing(html, "https://x")).toThrow(ListingParseError);
  });

  it("returns empty options array when no list items are present", () => {
    const html = "<html><body><h1>2007 Porsche 911 Carrera S Coupe</h1></body></html>";
    const spec = parseBatListing(html, "https://x");
    expect(spec.options).toEqual([]);
  });
});
