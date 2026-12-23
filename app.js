const formatMoney = (value) => new Intl.NumberFormat("fr-FR").format(value);
const formatFee = (value) => value.toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, " ");

let balance = 245800;
let merchantBalance = 0;
let isMerchant = false;
let balanceHidden = false;
let cartCount = 0;
let cartItems = [];
let savingsBalance = 0;
let prepaidBalance = 0;
let prepaidCard = null;
let merchantStatus = localStorage.getItem("jojopay_merchant_status") || "none";
let merchantTodaySales = 0;
let merchantTodayFees = 0;
let merchantLinkedPhone = localStorage.getItem("jojopay_merchant_linked_phone") || "+225 07 12 34 56 78";
let merchantSurfaceType = localStorage.getItem("jojopay_merchant_surface") || "";
let merchantCumulativeSales = Number(localStorage.getItem("jojopay_merchant_cumulative") || 0);
let accountPin = localStorage.getItem("jojopay_account_pin") || "1234";
let personalWrongAttempts = Number(localStorage.getItem("jojopay_personal_wrong_attempts") || 0);
let merchantWrongAttempts = Number(localStorage.getItem("jojopay_merchant_wrong_attempts") || 0);
let personalLocked = localStorage.getItem("jojopay_personal_locked") === "true";
let merchantLocked = localStorage.getItem("jojopay_merchant_locked") === "true";

function getMerchantThreshold() {
  return merchantSurfaceType === "large" ? 2500000 : merchantSurfaceType === "small" ? 400000 : 0;
}

function calculateMerchantCommission(productAmount) {
  const threshold = getMerchantThreshold();
  if (!threshold) return { fee: 0, net: productAmount, reached: false };
  if (merchantCumulativeSales < threshold) {
    const remaining = threshold - merchantCumulativeSales;
    if (productAmount >= remaining) {
      merchantCumulativeSales += productAmount;
      const taxableAmount = productAmount - remaining;
      const fee = taxableAmount * 0.005;
      return { fee, net: productAmount - fee, reached: true };
    }
  } else {
    merchantCumulativeSales += productAmount;
    const fee = productAmount * 0.005;
    return { fee, net: productAmount - fee, reached: true };
  }
  merchantCumulativeSales += productAmount;
  return { fee: 0, net: productAmount, reached: false };
}

function calculateMerchantCommissionPreview(productAmount) {
  const threshold = getMerchantThreshold();
  if (!threshold || productAmount <= 0) return { fee: 0 };
  if (merchantCumulativeSales >= threshold) {
    return { fee: productAmount * 0.005 };
  }
  const remaining = threshold - merchantCumulativeSales;
  const taxableAmount = Math.max(0, productAmount - remaining);
  return { fee: taxableAmount * 0.005 };
}

function updateMerchantThresholdUI() {
  const threshold = getMerchantThreshold();
  const thresholdValue = document.getElementById("merchantThresholdValue");
  const thresholdLabel = document.getElementById("merchantThresholdLabel");
  if (!threshold) {
    thresholdLabel.textContent = "Type de surface";
    thresholdValue.textContent = "Non défini";
  } else {
    thresholdLabel.textContent = "Seuil de ventes";
    thresholdValue.textContent = formatMoney(threshold);
  }
  localStorage.setItem("jojopay_merchant_cumulative", String(merchantCumulativeSales));
}

function updateActiveBalance() {
  const activeBalance = isMerchant ? merchantBalance : balance;
  document.getElementById("mainBalance").textContent = balanceHidden ? "••••••" : formatMoney(activeBalance);
  document.getElementById("balanceLabel").textContent = isMerchant ? "Marchand agréé" : "Compte particulier";
  document.getElementById("personalBalance").textContent = `${balanceHidden ? "••••" : formatMoney(balance)} FCFA`;
  document.getElementById("merchantBalance").textContent = `${balanceHidden ? "••••" : formatMoney(merchantBalance)} FCFA`;
  document.getElementById("merchantMainBalance").textContent = balanceHidden ? "••••" : formatMoney(merchantBalance);
  document.getElementById("merchantCardBalance").textContent = `${balanceHidden ? "••••" : formatMoney(merchantBalance)} FCFA`;
  document.getElementById("merchantPersonalBalance").textContent = `${balanceHidden ? "••••" : formatMoney(balance)} FCFA`;
  document.getElementById("linkedPersonalPhone").textContent = merchantLinkedPhone;
  document.getElementById("adminPersonalBalance").textContent = `${formatMoney(balance)} FCFA`;
  document.getElementById("adminMerchantBalance").textContent = `${formatMoney(merchantBalance)} FCFA`;
  document.getElementById("adminTotalBalance").textContent = `${formatMoney(balance + merchantBalance)} FCFA`;
}

const views = {
  home: "homeView",
  send: "sendView",
  deposit: "depositView",
  withdraw: "withdrawView",
  shop: "shopView",
  activity: "activityView",
  profile: "profileView",
  services: "servicesView",
  savings: "savingsView",
  prepaid: "prepaidView",
  banks: "banksView",
  appSettings: "appSettingsView",
  financeHub: "financeHubView",
  merchantHome: "merchantHomeView",
  admin: "adminView"
};

function showView(name) {
  const targetId = views[name];
  if (!targetId) return;
  document.querySelector(".phone-frame")?.classList.toggle("merchant-mode", name === "merchantHome");
  document.querySelectorAll(".view").forEach((view) => view.classList.remove("active"));
  document.getElementById(targetId)?.classList.add("active");

  document.querySelectorAll(".mobile-nav button, .rail-item").forEach((button) => button.classList.remove("active"));
  document.querySelectorAll(`[data-view="${name}"]`).forEach((button) => {
    if (button.classList.contains("mobile-nav") || button.closest(".mobile-nav") || button.closest(".rail-nav")) button.classList.add("active");
  });
  if (name === "home") document.querySelector('.mobile-nav [data-view="home"]')?.classList.add("active");
  if (name === "send") document.querySelector('.mobile-nav [data-view="send"]')?.classList.add("active");
  if (name === "shop") document.querySelector('.mobile-nav [data-view="shop"]')?.classList.add("active");
  if (name === "activity") document.querySelector('.mobile-nav [data-view="activity"]')?.classList.add("active");
  document.querySelector(".view.active")?.scrollTo(0, 0);
  if (name === "deposit") {
    const merchantMode = isMerchant && merchantStatus === "approved";
    document.getElementById("merchantRechargeInfo").hidden = !merchantMode;
    document.getElementById("distributorCodeLabel").hidden = !merchantMode;
    document.getElementById("depositSourceLabel").hidden = merchantMode;
  }
}

document.querySelectorAll("[data-view]").forEach((button) => {
  button.addEventListener("click", () => showView(button.dataset.view));
});

document.querySelectorAll("[data-action]").forEach((button) => {
  button.addEventListener("click", () => {
    if (button.dataset.action === "receive") openQr();
    else showView(button.dataset.action);
  });
});

document.getElementById("toggleBalance").addEventListener("click", function () {
  balanceHidden = !balanceHidden;
  updateActiveBalance();
  this.setAttribute("aria-label", balanceHidden ? "Afficher le solde" : "Masquer le solde");
});

document.getElementById("personalAccountBtn").addEventListener("click", () => {
  if (personalLocked) return showToast("Compte particulier bloqué — contactez l’administrateur");
  openPin("personal", () => {
    isMerchant = false;
    document.getElementById("personalAccountBtn").classList.add("active");
    document.getElementById("merchantAccountBtn").classList.remove("active");
    document.getElementById("withdrawFeeLabel").textContent = "Frais de retrait particulier (1 %)";
    updateActiveBalance();
    showView("home");
    showToast("Compte particulier sélectionné");
  });
});

document.getElementById("merchantAccountBtn").addEventListener("click", () => {
  if (merchantLocked) return showToast("Compte marchand bloqué — validation administrateur requise");
  openPin("merchant", () => {
  if (merchantStatus !== "approved") {
    isMerchant = false;
    document.getElementById("personalAccountBtn").classList.add("active");
    document.getElementById("merchantAccountBtn").classList.remove("active");
    document.getElementById("merchantDossierModal").classList.add("open");
    showToast("Marchand agréé non validé par l’administrateur");
    return;
  }
  isMerchant = true;
  document.getElementById("merchantAccountBtn").classList.add("active");
  document.getElementById("personalAccountBtn").classList.remove("active");
  document.getElementById("withdrawFeeLabel").textContent = "Frais de retrait marchand (0,5 %)";
  updateActiveBalance();
  showView("merchantHome");
  showToast("Marchand agréé sélectionné");
  });
});

document.getElementById("merchantPersonalAccountBtn").addEventListener("click", () => {
  isMerchant = false;
  document.getElementById("personalAccountBtn").classList.add("active");
  document.getElementById("merchantAccountBtn").classList.remove("active");
  updateActiveBalance();
  showView("home");
});

document.getElementById("toggleMerchantBalance").addEventListener("click", function () {
  balanceHidden = !balanceHidden;
  updateActiveBalance();
  this.setAttribute("aria-label", balanceHidden ? "Afficher le solde marchand" : "Masquer le solde marchand");
});

document.getElementById("merchantCollectBtn").addEventListener("click", openQr);
const merchantQrPrintModal = document.getElementById("merchantQrPrintModal");
document.getElementById("printMerchantQrBtn").addEventListener("click", () => {
  merchantQrPrintModal.classList.add("open");
  drawQr("merchantPrintQrCanvas", "#f5a623");
});
document.getElementById("closeMerchantQrPrint").addEventListener("click", () => merchantQrPrintModal.classList.remove("open"));
merchantQrPrintModal.addEventListener("click", (event) => {
  if (event.target === merchantQrPrintModal) merchantQrPrintModal.classList.remove("open");
});
document.getElementById("printMerchantQr").addEventListener("click", () => window.print());
document.getElementById("merchantRechargeBtn").addEventListener("click", () => showView("deposit"));
document.getElementById("merchantWithdrawBtn").addEventListener("click", () => showView("withdraw"));
document.getElementById("merchantTransferBtn").addEventListener("click", () => {
  showView("send");
  const personalOption = document.querySelector('[data-transfer-type="personal"]');
  personalOption?.click();
});
document.getElementById("merchantSalesBtn").addEventListener("click", () => showToast("Historique des ventes affiché"));
document.getElementById("merchantViewAllSales").addEventListener("click", () => showView("activity"));

document.querySelectorAll(".network-option").forEach((option) => {
  option.addEventListener("click", () => {
    const picker = option.closest(".network-picker");
    picker.querySelectorAll(".network-option").forEach((item) => item.classList.remove("selected"));
    option.classList.add("selected");
  });
});

document.querySelectorAll(".transfer-option").forEach((option) => {
  option.addEventListener("click", () => {
    const type = option.dataset.transferType;
    document.getElementById("sendFee").textContent =
      type === "operator" ? "1,5 %" : type === "personal" ? "0 %" : "1 %";
    if (type === "personal") document.getElementById("recipient").value = merchantLinkedPhone;
  });
});

function updateMerchantStatusUI() {
  const label = document.getElementById("merchantModeLabel");
  const status = document.getElementById("merchantDossierStatus");
  document.getElementById("merchantLinkedPhone").value = merchantLinkedPhone;
  document.getElementById("merchantSurfaceType").value = merchantSurfaceType;
  if (merchantStatus === "approved") {
    label.textContent = "Validé";
    status.className = "dossier-status approved";
    status.innerHTML = "<span>Marchand agréé validé</span>";
  } else if (merchantStatus === "pending") {
    label.textContent = "En validation";
    status.className = "dossier-status";
    status.innerHTML = "<span>Dossier en cours de validation</span>";
  } else {
    label.textContent = "Non soumis";
    status.className = "dossier-status";
    status.innerHTML = "<span>Marchand agréé non créé</span>";
  }
}

document.getElementById("merchantModeSetting").addEventListener("click", () => {
  updateMerchantStatusUI();
  updateMerchantThresholdUI();
  updateActiveBalance();
  updateLockUI();
  openPin("personal", null);
  document.getElementById("merchantDossierModal").classList.add("open");
});

document.getElementById("closeMerchantDossier").addEventListener("click", () => {
  document.getElementById("merchantDossierModal").classList.remove("open");
});

document.getElementById("merchantDossierModal").addEventListener("click", (event) => {
  if (event.target === document.getElementById("merchantDossierModal")) {
    document.getElementById("merchantDossierModal").classList.remove("open");
  }
});

document.getElementById("merchantDossierForm").addEventListener("submit", (event) => {
  event.preventDefault();
  if (merchantStatus === "approved") return showToast("Marchand agréé déjà validé");
  merchantLinkedPhone = document.getElementById("merchantLinkedPhone").value.trim();
  merchantSurfaceType = document.getElementById("merchantSurfaceType").value;
  if (!merchantSurfaceType) return showToast("Sélectionnez le type de surface");
  localStorage.setItem("jojopay_merchant_linked_phone", merchantLinkedPhone);
  localStorage.setItem("jojopay_merchant_surface", merchantSurfaceType);
  merchantStatus = "pending";
  localStorage.setItem("jojopay_merchant_status", merchantStatus);
  updateMerchantStatusUI();
  updateMerchantThresholdUI();
  showToast("Dossier soumis à la validation des administrateurs");
});

updateMerchantStatusUI();

document.querySelectorAll(".service-list button").forEach((button) => {
  button.addEventListener("click", () => {
    document.getElementById("billService").value = button.dataset.serviceName;
  });
});

document.getElementById("billForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const amount = Number(document.getElementById("billAmount").value);
  if (amount > balance) return showToast("Solde insuffisant");
  balance -= amount;
  updateActiveBalance();
  showToast(`Paiement du service effectué : ${formatMoney(amount)} FCFA`);
  event.currentTarget.reset();
  showView("home");
});

document.getElementById("savingsForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const amount = Number(document.getElementById("savingsAmount").value);
  if (amount > balance) return showToast("Solde insuffisant");
  balance -= amount;
  savingsBalance += amount;
  document.getElementById("savingsBalance").textContent = `${formatMoney(savingsBalance)} FCFA`;
  document.getElementById("savingsSummary").textContent = `${formatMoney(savingsBalance)} FCFA disponible`;
  updateActiveBalance();
  showToast(`${formatMoney(amount)} FCFA placé dans l’épargne`);
  event.currentTarget.reset();
});

document.getElementById("withdrawSavings").addEventListener("click", () => {
  if (savingsBalance <= 0) return showToast("Aucune épargne disponible");
  balance += savingsBalance;
  const recovered = savingsBalance;
  savingsBalance = 0;
  document.getElementById("savingsBalance").textContent = "0 FCFA";
  document.getElementById("savingsSummary").textContent = "0 FCFA disponible";
  updateActiveBalance();
  showToast(`${formatMoney(recovered)} FCFA récupéré vers le compte principal`);
});

function randomDigits(length) {
  let value = "";
  crypto?.getRandomValues && (value = Array.from(crypto.getRandomValues(new Uint32Array(length)), (n) => n % 10).join(""));
  if (!value) for (let i = 0; i < length; i++) value += Math.floor(Math.random() * 10);
  return value;
}

document.getElementById("generatePrepaid").addEventListener("click", () => {
  const digits = randomDigits(16);
  const now = new Date();
  const year = String(now.getFullYear() + 4).slice(-2);
  const month = String(now.getMonth() + 1).padStart(2, "0");
  prepaidCard = { number: digits, exp: `${month}/${year}`, cvv: randomDigits(3), balance: prepaidBalance };
  document.getElementById("prepaidNumber").textContent = digits.match(/.{1,4}/g).join(" ");
  document.getElementById("prepaidExp").textContent = prepaidCard.exp;
  document.getElementById("prepaidCvv").textContent = prepaidCard.cvv;
  document.getElementById("prepaidSummary").textContent = `${formatMoney(prepaidBalance)} FCFA sur la carte`;
  showToast("Carte prépayée virtuelle Visa générée");
});

document.getElementById("reloadPrepaid").addEventListener("click", () => {
  if (!prepaidCard) return showToast("Générez d’abord votre carte");
  const amount = Number(document.getElementById("prepaidAmount").value);
  if (!amount || amount < 500) return showToast("Montant minimum : 500 FCFA");
  if (amount > balance) return showToast("Solde insuffisant");
  balance -= amount;
  prepaidBalance += amount;
  prepaidCard.balance = prepaidBalance;
  document.getElementById("prepaidSummary").textContent = `${formatMoney(prepaidBalance)} FCFA sur la carte`;
  updateActiveBalance();
  showToast(`Carte rechargée de ${formatMoney(amount)} FCFA`);
});

document.getElementById("recoverPrepaid").addEventListener("click", () => {
  if (!prepaidCard) return showToast("Aucune carte prépayée");
  if (prepaidBalance <= 0) return showToast("Solde carte vide");
  balance += prepaidBalance;
  const recovered = prepaidBalance;
  prepaidBalance = 0;
  prepaidCard.balance = 0;
  document.getElementById("prepaidSummary").textContent = "0 FCFA sur la carte";
  updateActiveBalance();
  showToast(`${formatMoney(recovered)} FCFA récupéré sur le compte principal`);
});

document.getElementById("deletePrepaid").addEventListener("click", () => {
  if (!prepaidCard) return showToast("Aucune carte à supprimer");
  prepaidCard = null;
  prepaidBalance = 0;
  document.getElementById("prepaidNumber").textContent = "•••• •••• •••• ••••";
  document.getElementById("prepaidExp").textContent = "••/••";
  document.getElementById("prepaidCvv").textContent = "•••";
  document.getElementById("prepaidSummary").textContent = "Non générée";
  showToast("Carte prépayée supprimée");
});

document.getElementById("privacyPolicyBtn").addEventListener("click", () => {
  showToast("Politique de confidentialité Visa ouverte");
});
document.getElementById("cardTermsBtn").addEventListener("click", () => {
  showToast("Conditions générales d’utilisation Visa ouvertes");
});

document.querySelectorAll(".bank-list button").forEach((button) => {
  button.addEventListener("click", () => showToast(`${button.dataset.bank} sélectionnée`));
});

document.getElementById("generateActivation").addEventListener("click", () => {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const digits = randomDigits(4);
  let result = "";
  for (let i = 0; i < 4; i++) result += letters[Math.floor(Math.random() * letters.length)];
  document.getElementById("activationKey").textContent = `${result}${digits}`;
  showToast("Clé d’activation générée");
});

document.getElementById("withdrawScanBtn").addEventListener("click", openQr);

document.getElementById("addAccountSetting").addEventListener("click", openSignup);
document.getElementById("inviteFriendSetting").addEventListener("click", () => showToast("Lien d’invitation JoJoPay prêt"));
document.getElementById("promoSetting").addEventListener("click", () => showToast("Zone code promotionnel ouverte"));
document.getElementById("agentsSetting").addEventListener("click", () => showToast("Recherche des agents à proximité"));
document.getElementById("limitsSetting").addEventListener("click", () => showToast("Votre plafond actuel : vérification en cours"));
document.getElementById("supportSettingApp").addEventListener("click", () => supportModal.classList.add("open"));
document.getElementById("pinSetting").addEventListener("click", openSignup);
document.getElementById("devicesSetting").addEventListener("click", () => {
  showToast("Appareils connectés : +225 07 12 34 56 78");
});

const signupModal = document.getElementById("signupModal");
const signupForm = document.getElementById("signupForm");
function openSignup() {
  signupModal.classList.add("open");
}

const pinModal = document.getElementById("pinModal");
let pendingPinAction = null;

function openPin(accountType, action) {
  pendingPinAction = action;
  document.getElementById("pinAccountLabel").textContent =
    accountType === "merchant" ? "Compte marchand vendeur" : "Compte particulier";
  document.getElementById("pinInput").value = "";
  const attempts = accountType === "merchant" ? merchantWrongAttempts : personalWrongAttempts;
  const maxAttempts = accountType === "merchant" ? 2 : 3;
  document.getElementById("pinAttempts").textContent = `${Math.max(0, maxAttempts - attempts)} essais disponibles`;
  pinModal.classList.add("open");
  setTimeout(() => document.getElementById("pinInput").focus(), 100);
}

function isAccountLocked(accountType) {
  return accountType === "merchant" ? merchantLocked : personalLocked;
}

function updateLockUI() {
  const personalStatus = document.getElementById("personalLockStatus");
  const merchantStatusElement = document.getElementById("merchantLockStatus");
  if (personalStatus) {
    personalStatus.textContent = personalLocked ? "Particulier : bloqué" : "Particulier : actif";
    personalStatus.className = personalLocked ? "locked" : "";
  }
  if (merchantStatusElement) {
    merchantStatusElement.textContent = merchantLocked ? "Marchand : bloqué" : "Marchand : actif";
    merchantStatusElement.className = merchantLocked ? "locked" : "";
  }
}

document.getElementById("closePinModal").addEventListener("click", () => {
  pinModal.classList.remove("open");
  pendingPinAction = null;
});

document.getElementById("confirmPinBtn").addEventListener("click", () => {
  const pin = document.getElementById("pinInput").value;
  const accountType = document.getElementById("pinAccountLabel").textContent.includes("marchand") ? "merchant" : "personal";
  if (isAccountLocked(accountType)) return showToast("Compte bloqué — validation administrateur requise");
  if (pin.length !== 4) return showToast("Saisissez un code à 4 chiffres");
  if (pin !== accountPin) {
    if (accountType === "merchant") {
      merchantWrongAttempts += 1;
      localStorage.setItem("jojopay_merchant_wrong_attempts", String(merchantWrongAttempts));
      if (merchantWrongAttempts >= 2) {
        merchantLocked = true;
        localStorage.setItem("jojopay_merchant_locked", "true");
        pinModal.classList.remove("open");
        updateLockUI();
        showToast("Marchand agréé bloqué après 2 codes incorrects");
      } else {
        document.getElementById("pinAttempts").textContent = `${2 - merchantWrongAttempts} essais disponible(s)`;
        showToast("Code marchand incorrect — encore 1 essai");
      }
    } else {
      personalWrongAttempts += 1;
      localStorage.setItem("jojopay_personal_wrong_attempts", String(personalWrongAttempts));
      if (personalWrongAttempts >= 3) {
        personalLocked = true;
        localStorage.setItem("jojopay_personal_locked", "true");
        pinModal.classList.remove("open");
        updateLockUI();
        showToast("Compte particulier bloqué après 3 codes incorrects");
      } else {
        document.getElementById("pinAttempts").textContent = `${3 - personalWrongAttempts} essais disponibles`;
        showToast("Code particulier incorrect");
      }
    }
    document.getElementById("pinInput").value = "";
    return;
  }
  if (accountType === "merchant") {
    merchantWrongAttempts = 0;
    localStorage.setItem("jojopay_merchant_wrong_attempts", "0");
  } else {
    personalWrongAttempts = 0;
    localStorage.setItem("jojopay_personal_wrong_attempts", "0");
  }
  pinModal.classList.remove("open");
  showToast("Code secret confirmé");
  if (typeof pendingPinAction === "function") pendingPinAction();
  pendingPinAction = null;
});

document.getElementById("editProfileBtn").addEventListener("click", openSignup);
document.getElementById("profileMenuBtn").addEventListener("click", () => showView("appSettings"));
document.getElementById("adminConsoleBtn").addEventListener("click", () => showView("admin"));

document.querySelectorAll(".block-subscriber").forEach((button) => {
  button.addEventListener("click", () => {
    personalLocked = true;
    merchantLocked = true;
    localStorage.setItem("jojopay_personal_locked", "true");
    localStorage.setItem("jojopay_merchant_locked", "true");
    document.getElementById("subscriberStatus1").textContent = "Bloqué";
    document.getElementById("subscriberStatus1").className = "account-status blocked";
    updateLockUI();
    showToast("Compte bloqué à distance");
  });
});

document.querySelectorAll(".reactivate-subscriber").forEach((button) => {
  button.addEventListener("click", () => {
    showToast("Réactivation soumise à vérification des informations");
  });
});

document.getElementById("adminVerificationForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const name = document.getElementById("reactivateName").value.trim();
  const birthDate = document.getElementById("reactivateBirthDate").value;
  const birthPlace = document.getElementById("reactivateBirthPlace").value.trim();
  const transactions = document.getElementById("reactivateTransactions").value.trim();
  if (!name || !birthDate || !birthPlace || !transactions) return;
  let savedProfile = null;
  try { savedProfile = JSON.parse(localStorage.getItem("jojopay_profile")); } catch (_) {}
  if (savedProfile) {
    const savedName = `${savedProfile.firstName || ""} ${savedProfile.lastName || ""}`.trim();
    if (name.toLowerCase() !== savedName.toLowerCase()
      || birthDate !== (savedProfile.birthDate || "")
      || birthPlace.toLowerCase() !== (savedProfile.birthPlace || "").toLowerCase()) {
      showToast("Informations d’identité non concordantes");
      return;
    }
  }
  personalLocked = false;
  merchantLocked = false;
  personalWrongAttempts = 0;
  merchantWrongAttempts = 0;
  localStorage.setItem("jojopay_personal_locked", "false");
  localStorage.setItem("jojopay_merchant_locked", "false");
  localStorage.setItem("jojopay_personal_wrong_attempts", "0");
  localStorage.setItem("jojopay_merchant_wrong_attempts", "0");
  document.getElementById("subscriberStatus1").textContent = "Actif";
  document.getElementById("subscriberStatus1").className = "account-status active";
  updateLockUI();
  showToast("Informations vérifiées : compte réactivé");
  event.currentTarget.reset();
});

document.getElementById("subscriberSearchBtn").addEventListener("click", () => {
  const search = document.getElementById("subscriberSearch").value.trim().toLowerCase().replace(/\s/g, "");
  document.querySelectorAll(".subscriber-card").forEach((card) => {
    card.style.display = !search || card.dataset.subscriber.toLowerCase().replace(/\s/g, "").includes(search) ? "" : "none";
  });
});
document.getElementById("closeSignup").addEventListener("click", () => signupModal.classList.remove("open"));
signupModal.addEventListener("click", (event) => {
  if (event.target === signupModal) signupModal.classList.remove("open");
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    document.querySelectorAll(".modal-backdrop.open").forEach((modal) => modal.classList.remove("open"));
  }
});
signupForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const profile = {
    lastName: document.getElementById("signupLastName").value.trim(),
    firstName: document.getElementById("signupFirstName").value.trim(),
    birthDate: document.getElementById("signupBirthDate").value,
    birthPlace: document.getElementById("signupBirthPlace").value.trim(),
    phone: document.getElementById("signupPhone").value.trim()
  };
  const fullName = `${profile.firstName} ${profile.lastName}`;
  localStorage.setItem("jojopay_profile", JSON.stringify(profile));
  document.getElementById("profileFullName").textContent = fullName;
  document.querySelector(".user-block strong").textContent = fullName;
  document.querySelector(".user-block p").textContent = "JoJoPay";
  document.getElementById("profileAvatar").textContent = `${profile.firstName[0] || ""}${profile.lastName[0] || ""}`.toUpperCase();
  signupModal.classList.remove("open");
  showToast("Inscription JoJoPay enregistrée");
});

try {
  const savedProfile = JSON.parse(localStorage.getItem("jojopay_profile"));
  if (savedProfile) {
    const fullName = `${savedProfile.firstName} ${savedProfile.lastName}`;
    document.getElementById("signupLastName").value = savedProfile.lastName || "";
    document.getElementById("signupFirstName").value = savedProfile.firstName || "";
    document.getElementById("signupBirthDate").value = savedProfile.birthDate || "";
    document.getElementById("signupBirthPlace").value = savedProfile.birthPlace || "";
    document.getElementById("signupPhone").value = savedProfile.phone || "";
    document.getElementById("profileFullName").textContent = fullName;
    document.querySelector(".user-block strong").textContent = fullName;
    document.getElementById("profileAvatar").textContent = `${savedProfile.firstName[0] || ""}${savedProfile.lastName[0] || ""}`.toUpperCase();
  } else {
    openSignup();
  }
} catch (_) {
  openSignup();
}

const supportModal = document.getElementById("supportModal");
const callModal = document.getElementById("callModal");

document.getElementById("supportSetting").addEventListener("click", () => {
  supportModal.classList.add("open");
});

document.getElementById("closeSupport").addEventListener("click", () => {
  supportModal.classList.remove("open");
});

supportModal.addEventListener("click", (event) => {
  if (event.target === supportModal) supportModal.classList.remove("open");
});

document.getElementById("internetCallBtn").addEventListener("click", async () => {
  supportModal.classList.remove("open");
  callModal.classList.add("open");
  document.getElementById("callStatus").textContent = "Connexion Internet…";

  try {
    if (navigator.mediaDevices?.getUserMedia) {
      await navigator.mediaDevices.getUserMedia({ audio: true });
      document.getElementById("callStatus").textContent = "Appel Internet avec le 3333";
    } else {
      document.getElementById("callStatus").textContent = "Appel Internet prêt";
    }
  } catch (_) {
    document.getElementById("callStatus").textContent = "Appel Internet · autorisation audio requise";
  }
});

document.getElementById("hangupCallBtn").addEventListener("click", () => {
  callModal.classList.remove("open");
  showToast("Appel terminé");
});

document.getElementById("muteCallBtn").addEventListener("click", function () {
  this.classList.toggle("active");
  this.setAttribute("aria-label", this.classList.contains("active") ? "Rétablir le micro" : "Couper le micro");
});

document.getElementById("speakerCallBtn").addEventListener("click", function () {
  this.classList.toggle("active");
});

document.getElementById("chatSupportBtn").addEventListener("click", () => {
  supportModal.classList.remove("open");
  showToast("Chat du service client ouvert");
});

document.getElementById("withdrawAmount").addEventListener("input", function () {
  const amount = Number(this.value || 0);
  const rate = isMerchant ? 0.005 : 0.01;
  document.getElementById("withdrawFee").textContent = `${formatFee(amount * rate)} FCFA`;
});

document.getElementById("sendAmount").addEventListener("input", function () {
  const amount = Number(this.value || 0);
  const transferType = document.querySelector(".transfer-option.selected")?.dataset.transferType || "app";
  document.getElementById("sendFee").textContent = transferType === "operator"
    ? `${formatFee(amount * 0.015)} FCFA`
    : transferType === "personal"
      ? "0 FCFA"
      : `${formatFee(amount * 0.01)} FCFA`;
});

document.getElementById("depositAmount").addEventListener("input", function () {
  const amount = Number(this.value || 0);
  document.getElementById("depositFee").textContent = `${formatFee(amount * 0.003)} FCFA`;
});

function showToast(message) {
  const toast = document.getElementById("toast");
  toast.querySelector("p").textContent = message;
  toast.classList.add("show");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove("show"), 2600);
}

document.getElementById("sendForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const amount = Number(document.getElementById("sendAmount").value);
  const recipient = document.getElementById("recipient").value.trim();
  const transferType = document.querySelector(".transfer-option.selected")?.dataset.transferType || "app";
  const fee = transferType === "operator" ? amount * 0.015 : transferType === "personal" ? 0 : amount * 0.01;
  const activeBalance = isMerchant ? merchantBalance : balance;
  if (amount + fee > activeBalance) return showToast("Solde insuffisant");
  if (isMerchant && transferType === "personal") {
    merchantBalance -= amount;
    balance += amount;
  } else if (isMerchant) {
    merchantBalance -= amount + fee;
  } else {
    balance -= amount + fee;
  }
  updateActiveBalance();
  showToast(transferType === "operator"
    ? `Transfert opérateur de ${formatFee(amount)} FCFA · frais ${formatFee(fee)} FCFA`
    : transferType === "personal"
      ? `Transfert Marchand agréé vers particulier : ${formatFee(amount)} FCFA · frais 0 FCFA`
    : `Transfert JoJoPay de ${formatFee(amount)} FCFA · frais ${formatFee(fee)} FCFA`);
  event.currentTarget.reset();
  showView("home");
});

document.getElementById("depositForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const amount = Number(document.getElementById("depositAmount").value);
  const fee = amount * 0.003;
  const creditedAmount = amount - fee;
  if (isMerchant) {
    if (merchantStatus !== "approved") {
      showToast("Marchand agréé non validé");
      return;
    }
    const distributorCode = document.getElementById("distributorCode").value.trim();
    if (!/^DIST-\d{4}$/i.test(distributorCode)) {
      showToast("Code distributeur agréé requis");
      return;
    }
  }
  const selected = event.currentTarget.querySelector(".network-option.selected");
  const network = selected?.dataset.network || "Mobile";
  if (isMerchant) merchantBalance += creditedAmount;
  else balance += creditedAmount;
  updateActiveBalance();
  showToast(isMerchant
    ? `Rechargement marchand approuvé : ${formatFee(creditedAmount)} FCFA crédités`
    : `Dépôt via ${network} : ${formatFee(creditedAmount)} FCFA crédités · frais ${formatFee(fee)} FCFA`);
  event.currentTarget.reset();
  document.getElementById("depositFee").textContent = "0 FCFA";
  showView("home");
});

document.getElementById("withdrawForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const amount = Number(document.getElementById("withdrawAmount").value);
  const rate = isMerchant ? 0.005 : 0.01;
  const fee = amount * rate;
  const activeBalance = isMerchant ? merchantBalance : balance;
  if (amount + fee > activeBalance) return showToast("Solde insuffisant");
  if (isMerchant) merchantBalance -= amount + fee;
  else balance -= amount + fee;
  updateActiveBalance();
  showToast(`Retrait de ${formatFee(amount)} FCFA effectué · frais ${formatFee(fee)} FCFA`);
  event.currentTarget.reset();
  document.getElementById("withdrawFee").textContent = "0 FCFA";
  showView("home");
});

document.querySelectorAll(".add-cart").forEach((button) => {
  button.addEventListener("click", () => {
    cartCount += 1;
    const productName = button.dataset.serviceName
      || button.closest(".product-card")?.querySelector("p")?.textContent
      || "Produit JoJoPay";
    button.classList.add("selected-service");
    cartItems.push({
      id: `${Date.now()}-${cartCount}`,
      name: productName,
      price: Number(button.dataset.price),
      isService: Boolean(button.dataset.serviceName)
    });
    document.getElementById("cartCount").textContent = cartCount;
    button.textContent = "✓";
    showToast("Produit ajouté au panier");
  });
});

const cartModal = document.getElementById("cartModal");

function getCartTotal() {
  return cartItems.reduce((total, item) => total + item.price, 0);
}

function renderCart() {
  const container = document.getElementById("cartItems");
  const total = getCartTotal();
  const productTotal = cartItems.filter((item) => !item.isService).reduce((totalValue, item) => totalValue + item.price, 0);
  const commission = calculateMerchantCommissionPreview(productTotal);
  const fee = commission.fee;
  const net = total;

  if (cartItems.length === 0) {
    container.innerHTML = '<p class="empty-cart">Votre panier est vide</p>';
  } else {
    container.innerHTML = cartItems.map((item) => `
      <div class="cart-item">
        <strong>${item.name}</strong>
        <span>${formatMoney(item.price)} FCFA</span>
        <button class="remove-cart" data-cart-id="${item.id}" aria-label="Retirer ${item.name}">×</button>
      </div>
    `).join("");
  }

  document.getElementById("cartTotal").textContent = `${formatMoney(total)} FCFA`;
  document.getElementById("cartFee").textContent = fee > 0 ? `${formatFee(fee)} FCFA vendeur` : "0 FCFA vendeur";
  document.getElementById("merchantNet").textContent = `${formatFee(net)} FCFA`;
  document.getElementById("checkoutBtn").disabled = cartItems.length === 0;

  container.querySelectorAll(".remove-cart").forEach((button) => {
    button.addEventListener("click", () => {
      cartItems = cartItems.filter((item) => item.id !== button.dataset.cartId);
      cartCount = cartItems.length;
      document.getElementById("cartCount").textContent = cartCount;
      renderCart();
    });
  });
}

document.getElementById("cartBtn").addEventListener("click", () => {
  renderCart();
  cartModal.classList.add("open");
});

document.getElementById("closeCart").addEventListener("click", () => cartModal.classList.remove("open"));
cartModal.addEventListener("click", (event) => {
  if (event.target === cartModal) cartModal.classList.remove("open");
});

document.getElementById("checkoutBtn").addEventListener("click", () => {
  const saleAmount = getCartTotal();
  if (saleAmount === 0) return;

  if (saleAmount > balance) {
    showToast("Solde insuffisant pour payer cette commande");
    return;
  }

  const productAmount = cartItems
    .filter((item) => !item.isService)
    .reduce((total, item) => total + item.price, 0);
  const commission = calculateMerchantCommission(productAmount);
  const merchantFee = commission.fee;
  const merchantNet = commission.net;
  balance -= saleAmount;
  if (merchantNet > 0) {
    // The customer pays the full amount; only the seller's wallet absorbs the commission.
    merchantBalance += productAmount;
    if (merchantFee > 0) merchantBalance -= merchantFee;
    merchantTodaySales += productAmount;
    merchantTodayFees += merchantFee;
    document.getElementById("merchantTodaySales").textContent = `${formatMoney(merchantTodaySales)} FCFA`;
    document.getElementById("merchantTodayFee").textContent = `${formatMoney(merchantTodayFees)} FCFA`;
    document.getElementById("merchantTransactions").innerHTML = `
      <button class="transaction"><span class="merchant-icon transfer">J</span><span class="transaction-info"><strong>Vente client</strong><small>Aujourd’hui · Paiement marchand</small></span><span class="transaction-amount positive">+ ${formatMoney(merchantNet)} <small>FCFA net</small></span></button>
    `;
  }
  updateActiveBalance();
  cartItems = [];
  cartCount = 0;
  document.getElementById("cartCount").textContent = "0";
  document.querySelectorAll(".add-cart").forEach((button) => {
    button.classList.remove("selected-service");
    if (button.classList.contains("service-card")) button.innerHTML = button.dataset.serviceName?.includes("Internet")
      ? `<span>${formatMoney(Number(button.dataset.price))}</span><strong>FCFA</strong><small>Gratuit</small>`
      : `<span>${formatMoney(Number(button.dataset.price))}</span><strong>FCFA</strong><small>Gratuit</small>`;
    else button.textContent = "+";
  });
  cartModal.classList.remove("open");
  renderCart();
  showToast(productAmount > 0
    ? `Paiement OK — frais marchand ${formatFee(merchantFee)} FCFA · net ${formatFee(merchantNet)} FCFA`
    : "Achat de crédit ou Internet effectué — gratuit");
});

document.querySelectorAll(".category-pills button").forEach((button) => {
  button.addEventListener("click", () => {
    button.parentElement.querySelectorAll("button").forEach((item) => item.classList.remove("active"));
    button.classList.add("active");
    const category = button.dataset.category || "all";
    document.querySelectorAll("[data-service-category]").forEach((section) => {
      section.style.display = category === "all" || category === "telecom" || category === section.dataset.serviceCategory ? "" : "none";
    });
    const productGrid = document.querySelector("[data-product-category]");
    if (productGrid) productGrid.style.display = category === "all" || category === "products" ? "" : "none";
  });
});

document.querySelectorAll(".filter-pills button").forEach((button) => {
  button.addEventListener("click", () => {
    button.parentElement.querySelectorAll("button").forEach((item) => item.classList.remove("active"));
    button.classList.add("active");
  });
});

const qrModal = document.getElementById("qrModal");
function openQr() { qrModal.classList.add("open"); drawQr(); }
function closeQr() { qrModal.classList.remove("open"); }
document.getElementById("qrTopBtn").addEventListener("click", openQr);
document.getElementById("balanceQrBtn").addEventListener("click", openQr);
document.getElementById("merchantBalanceQrBtn").addEventListener("click", openQr);
document.getElementById("scanNavBtn").addEventListener("click", openQr);
qrModal.querySelector(".modal-close").addEventListener("click", closeQr);
qrModal.addEventListener("click", (event) => { if (event.target === qrModal) closeQr(); });

document.getElementById("staticQrBtn").addEventListener("click", () => {
  document.getElementById("staticQrBtn").classList.add("active");
  document.getElementById("dynamicQrBtn").classList.remove("active");
  document.getElementById("dynamicQrFields").classList.remove("open");
  drawQr();
});

document.getElementById("dynamicQrBtn").addEventListener("click", () => {
  document.getElementById("dynamicQrBtn").classList.add("active");
  document.getElementById("staticQrBtn").classList.remove("active");
  document.getElementById("dynamicQrFields").classList.add("open");
  drawQr();
});

document.getElementById("dynamicQrAmount").addEventListener("input", drawQr);

document.getElementById("qrReceiveBtn").addEventListener("click", () => {
  document.getElementById("staticQrBtn").click();
  showToast("QR personnel prêt à recevoir");
});
document.getElementById("qrSendBtn").addEventListener("click", () => {
  closeQr();
  showView("send");
});
document.getElementById("qrPayBtn").addEventListener("click", () => {
  closeQr();
  showView("services");
});
document.getElementById("qrScanBtn").addEventListener("click", () => {
  closeQr();
  showToast("Scanner QR prêt");
});
document.getElementById("qrCardBtn").addEventListener("click", () => {
  closeQr();
  showView("prepaid");
});

document.getElementById("shareQr").addEventListener("click", async () => {
  const amount = Number(document.getElementById("dynamicQrAmount").value || 0);
  const dynamic = document.getElementById("dynamicQrFields").classList.contains("open");
  const shareData = {
    title: "JoJoPay — Akissi Konan",
    text: dynamic && amount > 0
      ? `Paiement JoJoPay de ${formatMoney(amount)} FCFA pour Akissi Konan : +225 07 12 34 56 78`
      : "Payez Akissi Konan sur JoJoPay : +225 07 12 34 56 78"
  };
  if (navigator.share) {
    try { await navigator.share(shareData); } catch (_) {}
  } else {
    showToast("Informations JoJoPay prêtes à partager");
  }
});

function drawQr(canvasId = "qrCanvas", color = "#1f66d1") {
  const canvas = document.getElementById(canvasId);
  const ctx = canvas.getContext("2d");
  const size = canvas.width;
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = "#17304f";

  const modules = 29;
  const cell = size / modules;
  function finder(row, col) {
    for (let r = 0; r < 7; r++) for (let c = 0; c < 7; c++) {
      if (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4)) {
        ctx.fillRect((col + c) * cell, (row + r) * cell, cell + .2, cell + .2);
      }
    }
  }
  finder(2, 2); finder(2, 20); finder(20, 2);

  let seed = 1234;
  for (let row = 0; row < modules; row++) {
    for (let col = 0; col < modules; col++) {
      const inFinder = (row < 9 && col < 9) || (row < 9 && col > 19) || (row > 19 && col < 9);
      if (!inFinder) {
        seed = (seed * 9301 + 49297) % 233280;
        if (seed % 3 !== 0) ctx.fillRect(col * cell, row * cell, cell * .88, cell * .88);
      }
    }
  }
  ctx.fillStyle = color;
  ctx.fillRect(12 * cell, 12 * cell, 5 * cell, 5 * cell);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(13 * cell, 13 * cell, 3 * cell, 3 * cell);
  ctx.fillStyle = "#1f66d1";
  ctx.fillRect(13.65 * cell, 13.65 * cell, 1.7 * cell, 1.7 * cell);
}
