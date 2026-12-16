import {
  administrativeDirectorySource,
  districts,
  municipalitiesForDistrict,
  wardsForMunicipality,
} from "../data/nepalAdministrativeAreas";

type LocationField = "district" | "municipality" | "ward";

type NepalLocationFieldsProps = {
  district: string;
  municipality: string;
  ward: string;
  idPrefix: string;
  onChange: (field: LocationField, value: string) => void;
  errors?: Partial<Record<LocationField, string>>;
};

const inputClassName =
  "h-11 w-full rounded border border-[var(--color-border)] bg-white px-3 outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-100";

export default function NepalLocationFields({
  district,
  municipality,
  ward,
  idPrefix,
  onChange,
  errors = {},
}: NepalLocationFieldsProps) {
  const municipalities = municipalitiesForDistrict(district);
  const wards = wardsForMunicipality(district, municipality);

  return (
    <>
      <div>
        <label
          htmlFor={`${idPrefix}-district`}
          className="mb-1 block text-sm font-semibold"
        >
          District
        </label>
        <select
          id={`${idPrefix}-district`}
          value={district}
          onChange={(event) => {
            onChange("district", event.target.value);
            onChange("municipality", "");
            onChange("ward", "");
          }}
          className={inputClassName}
          aria-invalid={Boolean(errors.district)}
          required
        >
          <option value="">Select a district</option>
          {districts.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
        {errors.district && (
          <p className="mt-1 text-sm text-red-700">{errors.district}</p>
        )}
      </div>

      <div>
        <label
          htmlFor={`${idPrefix}-municipality`}
          className="mb-1 block text-sm font-semibold"
        >
          Municipality / Rural municipality
        </label>
        <select
          id={`${idPrefix}-municipality`}
          value={municipality}
          onChange={(event) => {
            onChange("municipality", event.target.value);
            onChange("ward", "");
          }}
          className={inputClassName}
          aria-invalid={Boolean(errors.municipality)}
          disabled={!district}
          required
        >
          <option value="">Select a municipality</option>
          {municipalities.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
        {errors.municipality && (
          <p className="mt-1 text-sm text-red-700">{errors.municipality}</p>
        )}
      </div>

      <div>
        <label
          htmlFor={`${idPrefix}-ward`}
          className="mb-1 block text-sm font-semibold"
        >
          Ward
        </label>
        <select
          id={`${idPrefix}-ward`}
          value={ward}
          onChange={(event) => onChange("ward", event.target.value)}
          className={inputClassName}
          aria-invalid={Boolean(errors.ward)}
          disabled={!municipality}
          required
        >
          <option value="">Select a ward</option>
          {wards.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
        {errors.ward && (
          <p className="mt-1 text-sm text-red-700">{errors.ward}</p>
        )}
      </div>

      <p className="text-xs text-[var(--color-muted)]">
        English names and ward options:{" "}
        <a
          href={administrativeDirectorySource.url}
          target="_blank"
          rel="noreferrer"
          className="font-medium text-teal-800 underline"
        >
          {administrativeDirectorySource.name} (
          {administrativeDirectorySource.license})
        </a>
        . Government reference:{" "}
        <a
          href={administrativeDirectorySource.governmentUrl}
          target="_blank"
          rel="noreferrer"
          className="font-medium text-teal-800 underline"
        >
          Department of Postal Services directory
        </a>
        .
      </p>
    </>
  );
}
