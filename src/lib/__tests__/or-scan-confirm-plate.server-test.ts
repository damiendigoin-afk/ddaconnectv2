import { describe, expect, it } from "vitest";
import { resolveOrConfirm, type OrConfirmInput, type OrConfirmState } from "../or-scan-confirm";
import { crossIxellio } from "../vehicle-dates";

function fixture(initialPlate: string, submittedPlate: string): { input: OrConfirmInput; state: OrConfirmState } {
  const vehicle = {
    plate: initialPlate, brand: "RENAULT", model: "MEGANE IV",
    vin: "VF1RFB00661718865", mileage: "140403",
    first_registration: "2018-10-16", first_registration_source: "ixellio",
    delivery_date: "2018-10-15",
  };
  return {
    input: {
      data: { vehicle, client: { last_name: "BOYMANS", first_name: "ROBERT" }, order: { or_number: "17665" } },
      doubts: [], orNumber: "17665",
      ix: crossIxellio(vehicle, { outcome: "auth_ok_vehicle_found", vehicle: { vin: vehicle.vin, dateMec: "16/10/2018" } }),
    },
    state: {
      vals: { "vehicle.plate": submittedPlate, "vehicle.brand": vehicle.brand, "vehicle.model": vehicle.model,
        "vehicle.mileage": vehicle.mileage, "client.last_name": "BOYMANS", "client.first_name": "ROBERT" },
      checked: false, vin: vehicle.vin, vinSource: "ocr_or", vinEdited: false,
      source: "", mec: vehicle.first_registration, mecSource: "ixellio", mecChoice: "", delivery: vehicle.delivery_date,
    },
  };
}

describe("resolveOrConfirm — identité de plaque et MEC Ixellio", () => {
  it.each([
    ["FF074QA", "FF074QA"],
    ["FF074QA", "FF-074-QA"],
    ["FF074QA", "ff 074 qa"],
    ["ff 074 qa", "FF-074-QA"],
    [" FF-074-QA ", " fF074qA "],
  ])("accepte les formats équivalents %s / %s sans arbitrage supplémentaire", (initial, submitted) => {
    const { input, state } = fixture(initial, submitted);
    const result = resolveOrConfirm(input, state, "2026-12-04");
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.error);
    expect(result.data.vehicle).toMatchObject({
      plate: "FF-074-QA", vin: "VF1RFB00661718865", mileage: "140403",
      brand: "RENAULT", model: "MEGANE IV", first_registration: "2018-10-16",
      first_registration_source: "ixellio", delivery_date: "2018-10-15",
    });
    expect(result.data.client).toMatchObject({ last_name: "BOYMANS", first_name: "ROBERT" });
    expect(result.data.order).toMatchObject({ or_number: "17665" });
  });

  it("vraie autre plaque : VIN et MEC Ixellio de l'ancienne plaque retirés, la nouvelle plaque part au recontrôle", () => {
    const { input, state } = fixture("FF074QA", "FF-075-QA");
    const result = resolveOrConfirm(input, { ...state, vinSource: "ixellio", checked: true }, "2026-12-04");
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.error);
    expect(result.data.vehicle["plate"]).toBe("FF-075-QA");
    expect(result.data.vehicle["first_registration"]).toBeUndefined();
    expect(result.data.vehicle["first_registration_source"]).toBeUndefined();
    expect(result.data.vehicle["vin"]).toBeUndefined();
    expect(result.data.vehicle["plate_confirmed"]).toBeUndefined();
    expect(result.data.vehicle).toMatchObject({ mileage: "140403", delivery_date: "2018-10-15" });
  });

  it("vraie autre plaque : VIN lu sur l'OR et MEC saisie à la main conservés", () => {
    const { input, state } = fixture("FF074QA", "FF-075-QA");
    const result = resolveOrConfirm(input, { ...state, mec: "2018-10-20", mecSource: "manuel" }, "2026-12-04");
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.error);
    expect(result.data.vehicle).toMatchObject({ plate: "FF-075-QA", vin: "VF1RFB00661718865", first_registration: "2018-10-20", first_registration_source: "manuel" });
  });
});