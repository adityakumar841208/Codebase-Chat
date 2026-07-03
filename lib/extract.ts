import AdmZip from "adm-zip";
import fs from "fs";

export async function extractArchive(
  archivePath: string,
  outputDir: string
) {
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, {
      recursive: true,
    });
  }

  const zip = new AdmZip(archivePath);

  zip.extractAllTo(outputDir, true);

  return outputDir;
}