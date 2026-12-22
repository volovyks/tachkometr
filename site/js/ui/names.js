// How a car is named: in full, by the model, by the version.

/** «Skoda Octavia 1.4 TSI (A7) 2017» */
export const fullName = ({ name, year }) => `${name} ${year}`;
/** «Skoda Octavia 2017»; versionText() goes under it. */
export const modelName = ({ brand, model, year }) => `${brand} ${model} ${year}`;
/** «1.4 TSI · 3-тє покоління (A7)» */
export const versionText = ({ modification, generation }) => [modification, generation].filter(Boolean).join(" · ");
