import directory from "./nepal-administrative-areas.json";

export type AdministrativeUnit = {
  province: string;
  provinceNp: string;
  district: string;
  districtNp: string;
  municipality: string;
  municipalityNp: string;
  wards: number[];
};

type AdministrativeDirectory = {
  source: string;
  sourceUrl: string;
  license: string;
  units: AdministrativeUnit[];
};

const administrativeDirectory: AdministrativeDirectory = directory;

export const administrativeUnits = administrativeDirectory.units;

const legacyDistrictNames: Record<string, string> = {
  काठमाडौँ: "Kathmandu",
  डँडेलधुरा: "Dadeldhura",
  "नवलपरासी (बर्दघाट सुस्ता पूर्व)": "Nawalpur",
  "नवलपरासी (बर्दघाट सुस्ता पश्चिम)": "Parasi",
  "नवलपरासी (Bardaghat Susta East)": "Nawalpur",
  "नवलपरासी (Bardaghat Susta West)": "Parasi",
  प्यूठान: "Pyuthan",
  "रुकुम (पश्चिम भाग)": "Western Rukum",
  "रुकुम (पूर्वी भाग)": "Eastern Rukum",
  सिरहा: "Siraha",
  स्याङजा: "Syangja",
};

const legacyMunicipalityNames: Record<string, Record<string, string>> = {
  Okhaldhunga: {
    "मानेभन्ज्याङ्ग गाउँपालिका": "Manebhanjyang Rural Municipality",
  },
  Dhankuta: {
    "सहिदभुमी गाउँपालिका": "Sahidbhumi Rural Municipality",
  },
  Ilam: {
    "माङसेबुङ गाउापालिका": "Mangsebung Rural Municipality",
  },
  Jhapa: {
    "गौरिगञ्ज गाउँपालिका": "Gaurigunj Rural Municipality",
    "हल्दीबारी गाउँपालिका": "Haldibari Rural Municipality",
  },
  Saptari: {
    "अग्मीसयर कृष्ण सवरन गाउँपालिका": "Agnisaira Krishnasavaran Rural Municipality",
  },
  Parsa: {
    "ठोरी (सुवर्णपुर) गाउँपालिका": "Thori Rural Municipality",
    "बिरगन्ज महानगरपालिका": "Birgunj Metropolitan City",
  },
  Dolakha: {
    "गौरिशंकर गाउँपालिका": "Gaurishankar Rural Municipality",
    "बिगु गाउँपालिका": "Bigu Rural Municipality",
    "बैतेस्वर गाउँपालिका": "Baiteshowr Rural Municipality",
  },
  Lamjung: {
    "मस्र्याङ्गदी गाउँपालिका": "Marsyangdi Rural Municipality",
    "बेंसीशहर नगरापालिका": "Besisahar Municipality",
  },
  Baglung: {
    "बरेङ गाउँपालिका": "Bareng Rural Municipality",
  },
  Rolpa: {
    "थबाङ्ग गाउँपालिका": "Thawang Rural Municipality",
  },
  Rupandehi: {
    "तिलोत्तमा नगरापालिका": "Tilottama Municipality",
  },
  Jajarkot: {
    "भेरीमालिका नगरपालिका": "Bheri Municipality",
  },
  Kanchanpur: {
    "चाँदनी-दोधारा नगरपालिका": "Shuklaphanta Municipality",
  },
};

export const districts = [
  ...new Set(administrativeUnits.map((unit) => unit.district)),
].sort((a, b) => a.localeCompare(b));

export function municipalitiesForDistrict(district: string) {
  return administrativeUnits
    .filter((unit) => unit.district === district)
    .map((unit) => unit.municipality);
}

export function wardsForMunicipality(district: string, municipality: string) {
  const unit = administrativeUnits.find(
    (item) => item.district === district && item.municipality === municipality,
  );
  return unit?.wards ?? [];
}

export function englishDistrictName(name: string) {
  return (
    administrativeUnits.find(
      (unit) => unit.district === name || unit.districtNp === name,
    )?.district ??
    legacyDistrictNames[name] ??
    name
  );
}

export function englishMunicipalityName(
  district: string,
  municipality: string,
) {
  const englishDistrict = englishDistrictName(district);
  return (
    legacyMunicipalityNames[englishDistrict]?.[municipality] ??
    administrativeUnits.find(
      (unit) =>
        unit.district === englishDistrict &&
        (unit.municipality === municipality ||
          unit.municipalityNp === municipality),
    )?.municipality ??
    municipality
  );
}

export const administrativeDirectorySource = {
  name: administrativeDirectory.source,
  url: administrativeDirectory.sourceUrl,
  license: administrativeDirectory.license,
  governmentUrl: "https://gpo.gov.np/pages/postal-code-1259614658/",
};
