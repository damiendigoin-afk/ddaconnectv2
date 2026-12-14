// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ sign: vi.fn(), toastError: vi.fn() }));
vi.mock("@/lib/order-docs", () => ({ orderDocSignedUrl: mocks.sign }));
vi.mock("sonner", () => ({ toast: { error: mocks.toastError } }));

import { DocOriginalButton } from "@/components/parts/DocOriginalButton";
import { docOriginalLabel } from "@/lib/order-docs-rules";

const pdf = { storage_path: "fournisseurs/abc.pdf", mime_type: "application/pdf", file_name: "APV_20261208_926555.pdf" };
const tab = { location: { href: "" }, close: vi.fn() };

beforeEach(() => {
  mocks.sign.mockReset(); mocks.toastError.mockReset(); tab.location.href = ""; tab.close.mockReset();
  vi.spyOn(window, "open").mockReturnValue(tab as unknown as Window);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("accès au document d'origine d'un BL déjà lu", () => {
  it("libellé : PDF par type ou extension, sinon original", () => {
    expect(docOriginalLabel("application/pdf", "x")).toBe("Voir le PDF");
    expect(docOriginalLabel(null, "BL.PDF")).toBe("Voir le PDF");
    expect(docOriginalLabel("image/jpeg", "photo.jpg")).toBe("Voir l’original");
    expect(docOriginalLabel(null, null)).toBe("Voir l’original");
  });

  it("ouvre le lien signé dans un nouvel onglet sans déclencher la réception de la carte", async () => {
    mocks.sign.mockResolvedValue("https://signed.example/doc");
    const onReceive = vi.fn();
    render(<div onClick={onReceive}><button type="button" onClick={onReceive}>Carte</button><DocOriginalButton doc={pdf} /></div>);
    fireEvent.click(screen.getByRole("button", { name: "Voir le PDF" }));
    await waitFor(() => expect(tab.location.href).toBe("https://signed.example/doc"));
    expect(mocks.sign).toHaveBeenCalledTimes(1);
    expect(mocks.sign).toHaveBeenCalledWith("fournisseurs/abc.pdf", false);
    expect(window.open).toHaveBeenCalledWith("", "_blank");
    expect(onReceive).not.toHaveBeenCalled();
    // Le bouton document n'est jamais imbriqué dans un autre bouton.
    expect(screen.getByRole("button", { name: "Voir le PDF" }).parentElement?.closest("button")).toBeNull();
  });

  it("téléchargement : lien signé en mode téléchargement, sans nouvel onglet", async () => {
    mocks.sign.mockResolvedValue(null);
    render(<DocOriginalButton doc={pdf} />);
    fireEvent.click(screen.getByRole("button", { name: "Télécharger" }));
    await waitFor(() => expect(mocks.sign).toHaveBeenCalledWith("fournisseurs/abc.pdf", true));
    expect(window.open).not.toHaveBeenCalled();
  });

  it("accès refusé ou fichier absent : message clair, onglet refermé", async () => {
    mocks.sign.mockResolvedValue(null);
    render(<DocOriginalButton doc={{ ...pdf, mime_type: "image/jpeg", file_name: "bl.jpg" }} />);
    fireEvent.click(screen.getByRole("button", { name: "Voir l’original" }));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledTimes(1));
    expect(tab.close).toHaveBeenCalledTimes(1);
    expect(tab.location.href).toBe("");
  });

  it("aucun bouton sans fichier enregistré", () => {
    const { container } = render(<DocOriginalButton doc={{ storage_path: null, mime_type: null, file_name: null }} />);
    expect(container.innerHTML).toBe("");
  });
});
