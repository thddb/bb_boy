import {initializeApp} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth,
  verifyPasswordResetCode,
  confirmPasswordReset,
  signOut
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

const cfg={
  apiKey:"AIzaSyDgu93UfzThArwTLL48FQzBR0kP3WzNGxs",
  authDomain:"ccu-baseball-team.firebaseapp.com",
  projectId:"ccu-baseball-team",
  storageBucket:"ccu-baseball-team.firebasestorage.app",
  messagingSenderId:"809746376032",
  appId:"1:809746376032:web:14f0f3c3c5f0b0bb6fea05"
};

const app=initializeApp(cfg);
const auth=getAuth(app);
const params=new URLSearchParams(location.search);
const mode=params.get("mode");
const oobCode=params.get("oobCode");
const statusElement=document.querySelector("#status");
const form=document.querySelector("#reset-form");
const result=document.querySelector("#result");
const submitButton=document.querySelector("#submit-button");
const password=document.querySelector("#password");
const passwordConfirm=document.querySelector("#password-confirm");
const themeButton=document.querySelector("#theme-button");

function updateThemeButton(){
  themeButton.textContent=document.documentElement.dataset.theme==="dark"?"日間":"夜間";
}

themeButton.addEventListener("click",()=>{
  const theme=document.documentElement.dataset.theme==="dark"?"light":"dark";
  document.documentElement.dataset.theme=theme;
  try{localStorage.setItem("th",theme)}catch{}
  updateThemeButton();
});

updateThemeButton();

function showError(message){
  statusElement.textContent=message;
  statusElement.className="tag w";
  form.hidden=true;
}

function resetError(error){
  const messages={
    "auth/invalid-action-code":"重設連結無效或已使用。",
    "auth/expired-action-code":"重設連結已過期，請重新申請。",
    "auth/weak-password":"密碼至少需要 6 個字元。",
    "auth/user-disabled":"這個帳號已停用。",
    "auth/user-not-found":"找不到這個帳號。"
  };
  return messages[error.code]||"重設密碼失敗，請稍後再試。";
}

if(mode!=="resetPassword"||!oobCode){
  showError("這不是有效的密碼重設連結。");
}else{
  verifyPasswordResetCode(auth,oobCode)
    .then(email=>{
      statusElement.textContent=`請為 ${email} 設定新密碼`;
      form.hidden=false;
    })
    .catch(error=>showError(resetError(error)));
}

form.addEventListener("submit",async event=>{
  event.preventDefault();

  if(password.value.length<6){
    showError("密碼至少需要 6 個字元。");
    form.hidden=false;
    return;
  }
  if(password.value!==passwordConfirm.value){
    showError("兩次輸入的密碼不一致。");
    form.hidden=false;
    passwordConfirm.focus();
    return;
  }

  submitButton.disabled=true;
  submitButton.textContent="重設中...";

  try{
    await confirmPasswordReset(auth,oobCode,password.value);
    await signOut(auth);
    form.hidden=true;
    statusElement.hidden=true;
    result.hidden=false;
  }catch(error){
    submitButton.disabled=false;
    submitButton.textContent="確認重設密碼";
    showError(resetError(error));
  }
});
