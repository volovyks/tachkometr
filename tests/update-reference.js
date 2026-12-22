#!/usr/bin/env node
// Counts the reference cars anew and saves them. Run it only after a deliberate change of a formula, and look at the diff
// before committing: your change should explain every number that moved.
import { join } from "node:path";
import { ROOT, writeText } from "../scripts/lib/site.js";
import { countReference, REFERENCE } from "./lib/reference.js";

const costs = countReference();
writeText(join(ROOT, REFERENCE), `${JSON.stringify(costs, null, 1)}\n`);
console.log(`${REFERENCE}: ${Object.keys(costs).length} cars updated`);
