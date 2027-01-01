// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import type { ItemShort } from "../types/wfm";
import { ItemImage } from "./ItemImage";
import { loadItemImageUrl } from "../lib/imageCache";

vi.mock("../lib/imageCache", () => ({
  loadItemImageUrl: vi.fn(),
}));

const mockedLoad = vi.mocked(loadItemImageUrl);

beforeEach(() => {
  mockedLoad.mockReset();
});

afterEach(cleanup);

describe("ItemImage", () => {
  it("requests subIcon for prime part items with subIcon", async () => {
    const bp: ItemShort = {
      id: "bp-1",
      slug: "tipedo_prime_blueprint",
      tags: ["prime", "weapon", "blueprint"],
      i18n: {
        en: {
          name: "Tipedo Prime Blueprint",
          icon: "items/images/en/tipedo_prime_set.png",
          thumb: "items/images/en/thumbs/tipedo_prime_set.png",
          subIcon: "sub_icons/blueprint_128x128.png",
        },
      },
    };
    mockedLoad.mockResolvedValue("data:image/png;base64,bp");

    render(<ItemImage item={bp} alt="Tipedo Prime Blueprint" />);

    await waitFor(() => {
      expect(mockedLoad).toHaveBeenCalledWith(
        "items/images/en/thumbs/tipedo_prime_set.png",
        "items/images/en/tipedo_prime_set.png",
        "sub_icons/blueprint_128x128.png",
      );
    });
    const img = (await screen.findByRole("img")) as HTMLImageElement;
    expect(img.src).toBe("data:image/png;base64,bp");
  });

  it("falls back to thumb/icon when subIcon is absent (sets)", async () => {
    const set: ItemShort = {
      id: "set-1",
      slug: "tipedo_prime_set",
      tags: ["prime", "weapon", "set"],
      i18n: {
        en: {
          name: "Tipedo Prime Set",
          icon: "items/images/en/tipedo_prime_set.png",
          thumb: "items/images/en/thumbs/tipedo_prime_set.png",
        },
      },
    };
    mockedLoad.mockResolvedValue("data:image/png;base64,set");

    render(<ItemImage item={set} alt="Tipedo Prime Set" />);

    await waitFor(() => {
      expect(mockedLoad).toHaveBeenCalledWith(
        "items/images/en/thumbs/tipedo_prime_set.png",
        "items/images/en/tipedo_prime_set.png",
        undefined,
      );
    });
    const img = (await screen.findByRole("img")) as HTMLImageElement;
    expect(img.src).toBe("data:image/png;base64,set");
  });
});
