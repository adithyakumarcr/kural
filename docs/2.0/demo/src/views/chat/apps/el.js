// Marks an element of the customer's page, so "Select an element" can find it: v-bind="el('save', 'Save button', { file, prop })"
export const el = (id, t, data = {}) => ({ "data-el": id, "data-name": t, "data-more": JSON.stringify(data) });
