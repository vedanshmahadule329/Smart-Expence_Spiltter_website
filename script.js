const $ = id => document.getElementById(id);

let friends = JSON.parse(localStorage.getItem("smart_friends") || "[]");
let expenses = JSON.parse(localStorage.getItem("smart_expenses") || "[]");

function saveData() {
    localStorage.setItem("smart_friends", JSON.stringify(friends));
    localStorage.setItem("smart_expenses", JSON.stringify(expenses));
}

function money(amount) {
    return "₹" + (amount / 100).toFixed(2);
}

function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}

function scrollToExpense() {
    $("expenseFormPanel").scrollIntoView({ behavior: "smooth" });
}

function render() {
    $("totalSpent").textContent = money(
        expenses.reduce((sum, e) => sum + e.amount, 0)
    );

    $("totalTransactions").textContent = expenses.length;
    $("totalMembers").textContent = friends.length;

    $("friendsList").innerHTML = friends.length ?
        friends.map(f => `
      <div class="list-item">
        <div class="member-info">
          <div class="member-avatar">${escapeHTML(f.name[0].toUpperCase())}</div>
          <div><b>${escapeHTML(f.name)}</b>
          <small>Group member</small></div>
        </div>
        <button class="delete-btn" data-friend="${f.id}">Remove</button>
      </div>
    `).join("") :
        '<p class="muted">No members added yet.</p>';

    $("payer").innerHTML = '<option value="">Select friend</option>' +
        friends.map(f =>
            `<option value="${f.id}">${escapeHTML(f.name)}</option>`
        ).join("");

    $("participants").innerHTML = friends.length ?
        friends.map(f => `
      <label class="participant">
        <input type="checkbox" value="${f.id}" checked>
        ${escapeHTML(f.name)}
      </label>
    `).join("") :
        '<p class="muted">Add friends first.</p>';

    renderExpenses();
    renderBalances();
}

// Add friend

$("friendForm").addEventListener("submit", e => {
    e.preventDefault();

    const name = $("friendName").value.trim();

    if (!name) return;

    if (friends.some(f => f.name.toLowerCase() === name.toLowerCase())) {
        alert("This friend already exists!");
        return;
    }

    friends.push({
        id: crypto.randomUUID(),
        name
    });

    $("friendName").value = "";

    saveData();
    render();
});

// Add expense

$("expenseForm").addEventListener("submit", e => {
    e.preventDefault();

    const description = $("description").value.trim();
    const amount = Math.round(Number($("amount").value) * 100);
    const payer = $("payer").value;

    const participants = [
        ...$("participants").querySelectorAll("input:checked")
    ].map(input => input.value);

    if (!description || !Number.isSafeInteger(amount) || amount <= 0) {
        alert("Enter a valid expense amount.");
        return;
    }

    if (!friends.some(f => f.id === payer)) {
        alert("Please select who paid.");
        return;
    }

    if (participants.length === 0) {
        alert("Select at least one member to split.");
        return;
    }

    expenses.push({
        id: crypto.randomUUID(),
        description,
        amount,
        payer,
        participants,
        date: new Date().toISOString()
    });

    $("expenseForm").reset();

    saveData();
    render();

    alert("Expense added successfully! 🎉");
});

// Show expenses

function renderExpenses() {
    $("expenseList").innerHTML = expenses.length ?
        [...expenses].reverse().map(e => {
            const payer = friends.find(f => f.id === e.payer);

            return `
          <div class="list-item">
            <div class="member-info">
              <div class="member-avatar">₹</div>
              <div>
                <b>${escapeHTML(e.description)}</b>
                <small>Paid by ${escapeHTML(payer?.name || "Unknown")} ·
                ${new Date(e.date).toLocaleDateString()}</small>
              </div>
            </div>

            <div style="text-align:right">
              <div class="amount">${money(e.amount)}</div>
              <button class="delete-btn" data-expense="${e.id}">Delete</button>
            </div>
          </div>
        `;
        }).join("") :
        '<p class="muted">No transactions yet. Add your first expense!</p>';
}

// Calculate balances

function calculateBalances() {
    const balances = {};

    friends.forEach(f => balances[f.id] = 0);

    expenses.forEach(e => {
        if (!(e.payer in balances)) return;

        const members = e.participants.filter(id => id in balances);

        if (!members.length) return;

        // Payer receives credit for full payment
        balances[e.payer] += e.amount;

        // Divide amount equally in paise
        const share = Math.floor(e.amount / members.length);
        const remainder = e.amount % members.length;

        members.forEach((id, index) => {
            balances[id] -= share + (index < remainder ? 1 : 0);
        });
    });

    return balances;
}

// Show member balances and settlements

function renderBalances() {
    const balances = calculateBalances();

    $("balances").innerHTML = friends.length ?
        friends.map(f => {
            const value = balances[f.id];

            return `
          <div class="list-item">
            <div class="member-info">
              <div class="member-avatar">${escapeHTML(f.name[0].toUpperCase())}</div>
              <b>${escapeHTML(f.name)}</b>
            </div>

            <span class="${value >= 0 ? "green" : "red"} amount">
              ${value > 0 ? "+" : value < 0 ? "-" : ""}
              ${money(Math.abs(value))}
            </span>
          </div>
        `;
        }).join("") :
        '<p class="muted">Add friends to see balances.</p>';

    // Identify debtors and creditors

    let debtors = friends
        .map(f => ({ id: f.id, amount: -balances[f.id] }))
        .filter(f => f.amount > 0);

    let creditors = friends
        .map(f => ({ id: f.id, amount: balances[f.id] }))
        .filter(f => f.amount > 0);

    debtors.sort((a, b) => b.amount - a.amount);
    creditors.sort((a, b) => b.amount - a.amount);

    let settlements = [];
    let i = 0,
        j = 0;

    while (i < debtors.length && j < creditors.length) {
        const amount = Math.min(
            debtors[i].amount,
            creditors[j].amount
        );

        const from = friends.find(f => f.id === debtors[i].id);
        const to = friends.find(f => f.id === creditors[j].id);

        settlements.push(`
      <div class="list-item">
        <div>
          <b>${escapeHTML(from.name)}</b>
          <small style="color:#8996ad"> pays ${escapeHTML(to.name)}</small>
        </div>
        <span class="amount">${money(amount)}</span>
      </div>
    `);

        debtors[i].amount -= amount;
        creditors[j].amount -= amount;

        if (debtors[i].amount === 0) i++;
        if (creditors[j].amount === 0) j++;
    }

    $("settlementsList").innerHTML = settlements.length ?
        settlements.join("") :
        '<p class="muted">Everyone is settled up! 🎉</p>';
}

// Delete friend and expense

document.addEventListener("click", e => {

    const friendId = e.target.dataset.friend;
    const expenseId = e.target.dataset.expense;

    if (friendId) {
        const hasExpenses = expenses.some(x =>
            x.payer === friendId || x.participants.includes(friendId)
        );

        if (hasExpenses) {
            alert("This member has expenses. Delete related expenses first.");
            return;
        }

        friends = friends.filter(f => f.id !== friendId);

        saveData();
        render();
    }

    if (expenseId) {
        if (confirm("Are you sure you want to delete this expense?")) {
            expenses = expenses.filter(e => e.id !== expenseId);

            saveData();
            render();
        }
    }
});

// Initial dashboard

render();