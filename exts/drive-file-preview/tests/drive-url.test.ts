import { describe, expect, it } from "vitest";
import { authUserFromUrl, downloadUrl, fileIdFromRows, fileIdFromUrl } from "../src/drive-url";

describe("fileIdFromUrl", () => {
  it("reads the id of a file link", () => {
    expect(fileIdFromUrl("https://drive.google.com/file/d/1o-7IN_x/view?usp=sharing")).toBe(
      "1o-7IN_x",
    );
    expect(fileIdFromUrl("https://drive.google.com/u/1/file/d/abc/view")).toBe("abc");
  });

  it("returns null for a folder", () => {
    expect(fileIdFromUrl("https://drive.google.com/drive/folders/abc")).toBeNull();
  });
});

describe("authUserFromUrl", () => {
  it("reads the account from the path or the parameter", () => {
    expect(authUserFromUrl("https://drive.google.com/drive/u/2/folders/abc")).toBe(2);
    expect(authUserFromUrl("https://drive.google.com/file/d/abc/view?authuser=1")).toBe(1);
  });

  it("defaults to the first account", () => {
    expect(authUserFromUrl("https://drive.google.com/drive/folders/abc")).toBe(0);
    expect(authUserFromUrl("https://drive.google.com/file/d/abc/view?authuser=x")).toBe(0);
  });
});

describe("downloadUrl", () => {
  it("targets the tab's account", () => {
    expect(downloadUrl("abc", 1)).toBe("https://drive.google.com/u/1/uc?export=download&id=abc");
  });
});

describe("fileIdFromRows", () => {
  function rows(...entries: [string, string][]): Document {
    document.body.innerHTML = entries
      .map(([id, name]) => `<div data-id="${id}">${name}</div>`)
      .join("");
    return document;
  }

  it("finds the row with the file's name", () => {
    expect(fileIdFromRows(rows(["1", "a.html"], ["2", "b.html"]), "b.html")).toBe("2");
  });

  it("counts the several elements one row has as one file", () => {
    expect(fileIdFromRows(rows(["1", "a.html"], ["1", "a.html"]), "a.html")).toBe("1");
  });

  it("returns null when the name is missing or ambiguous", () => {
    expect(fileIdFromRows(rows(["1", "a.html"]), "b.html")).toBeNull();
    expect(fileIdFromRows(rows(["1", "a.html"], ["2", "a.html"]), "a.html")).toBeNull();
  });
});
