const filters = document.querySelector(".filters");
const buttons = [...filters.querySelectorAll("button")];
const items = [...document.querySelectorAll("[data-category]")];
filters.hidden = false;
buttons.forEach(button => {
  button.addEventListener("click", () => {
    const category = button.dataset.filter;
    buttons.forEach(option => option.setAttribute("aria-pressed", String(option === button)));
    items.forEach(item => {
      item.hidden = category !== "All" && item.dataset.category !== category;
    });
    document.querySelector("#filter-status").textContent = items.filter(item => !item.hidden).length + " menu items shown.";
  });
});

