import { expect, it } from "vitest";
import { imitated } from "./render/webgl";
import { sharpness } from "./tray";

it("draws ordinary screens at twice their pixels, in whole multiples", () => {
  expect(sharpness(1000 * 240, 1, "webgl")).toBe(2);
  expect(sharpness(1000 * 240, 1.25, "webgl")).toBe(2.5);
});
it("tells a real graphics card from one the processor imitates", () => {
  for (const name of ["ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)", "llvmpipe (LLVM 15.0.7, 256 bits)", "ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11)", "Apple Software Renderer"]) expect(imitated(name)).toBe(true);
  for (const name of ["ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11)", "ANGLE (NVIDIA, NVIDIA GeForce RTX 3050 Direct3D11)", "Apple GPU", "Mali-G78", "Adreno (TM) 650"]) expect(imitated(name)).toBe(false);
});
it("stays within reach of the graphics card, and leaves sharp screens alone", () => {
  expect(sharpness(1920 * 1000, 1.25, "webgl")).toBe(1.25);
  expect(sharpness(400 * 240, 2, "webgl")).toBe(2);
  expect(sharpness(400 * 240, 4, "webgl")).toBe(3);
  expect(sharpness(1000 * 240, 1.25, "canvas")).toBe(1.25);
});
