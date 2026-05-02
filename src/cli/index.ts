import { Command } from "commander";

const program = new Command();

program
  .name("appraise")
  .description("Appraise a 911 listing")
  .version("0.0.0")
  .argument("[url]", "listing URL (e.g. a BaT auction page)")
  .option("--json", "output JSON only")
  .option("--prose", "output prose only")
  .option("--both", "output both JSON and prose (default)")
  .action((url: string | undefined) => {
    if (!url) {
      program.help();
    }
    console.log(`appraise stub: would appraise ${url}`);
  });

program.parse();
