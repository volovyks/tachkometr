// Steps in the browser's history. An open card, filter sheet or explanation is a step of its own, so the phone's Back closes
// it instead of leaving the site.

export const STEP = {
  card: "card",
  linkedCard: "linked-card", // opened from a link: there is nothing on the site to go back to
  filters: "filters",
  how: "how"
};

export const currentStep = () => history.state?.step;
export const isCardStep = () => [STEP.card, STEP.linkedCard].includes(currentStep());

function change(method, step, address) {
  try {
    history[method](step ? { step } : null, "", address);
  } catch {
    // Safari allows 100 changes in 30 seconds; the site works without them
  }
}

export const addStep = (step, address = location.href) => change("pushState", step, address);
export const replaceStep = (step, address = location.href) => change("replaceState", step, address);
export const replaceAddress = (address) => replaceStep(currentStep(), address);
