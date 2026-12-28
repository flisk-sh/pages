# The Password Change That Locked Out a PIN: Untangling "Something Happened and Your PIN Isn't Available" on a Passwordless Windows 11 Laptop

## A Monday morning sign-in that refused the PIN

My aunt Letty keeps her tailoring orders and supplier invoices on a Windows 11 laptop. She signs in with a four-digit PIN and has not typed her Microsoft account password in years. Last week an email warned that someone had tried to sign in to her Microsoft account from another country. She did the sensible thing and changed the password from her phone.

The next morning the laptop connected to the shop Wi-Fi and showed a message instead of the PIN box:

"Something happened and your PIN isn't available. Click to set up your PIN again."

She clicked. Windows asked her to confirm her identity with the Microsoft account password, the new one from the night before. It was rejected, and so was the old one. By the time she called me, she was sure the account had been hacked.

It had not. We found two ordinary causes working together: a password change the laptop had not fully caught up with, and a security setting that had removed the password as a sign-in option. Here is how we worked it out.

## Why a PIN can stop working after a password change

A Windows Hello PIN is not stored on Microsoft's servers. It lives on the device, protected by the TPM, and unlocks credentials that Windows keeps locally for that account. That is why a PIN from one PC never works on another, and why the PIN itself does not change when you change your Microsoft account password.

The trouble starts when Windows decides it needs to re-verify the account. A password change, a security alert, a long stretch offline, or a damaged credential store can all lead to the "PIN isn't available" message. Windows then asks you to prove who you are with the account password before it lets you create a new PIN. If the password is mistyped, cannot be verified, or the password option is hidden, that step fails and it looks like a lockout.

## Step 1: Rule out simple typing problems

Before assuming anything serious, I checked the obvious.

- **Keyboard layout.** The laptop had US and UK layouts installed. On the UK layout, some symbols in her new password sat on different keys. I used the language indicator at the bottom right of the sign-in screen to switch to US.
- **Caps Lock.** The password had capital letters, and a stuck Caps Lock changes them without any warning on the sign-in screen.
- **Old versus new password.** If the password was changed only recently, or while the PC was offline, it is worth trying the old password once as well, carefully.

None of these was the cause, but they take a minute and explain many "wrong password" reports.

## Step 2: Make sure the laptop is online

The sign-in screen has a network icon in the bottom-right corner. Letty's laptop showed it connected. When a Microsoft account password is changed online, the PC needs to reach Microsoft to confirm the new one. On an offline laptop, Windows may keep rejecting a password it cannot verify.

If the icon shows no connection, click it and join a Wi-Fi network, or plug in an Ethernet cable, then try again.

## Step 3: Find the missing password option

This was the real obstacle. When I looked for a different sign-in method, the only choices under the message were the PIN and a security key. There was no key icon for the password.

Windows 11 has a setting called **For improved security, only allow Windows Hello sign-in for Microsoft accounts on this device**. When it is on, the password option is removed from the sign-in screen for Microsoft accounts. It is part of Microsoft's move toward passwordless sign-in, and it can be turned on during setup or after an update. Letty did not remember enabling it, but it was on.

That setting is harmless while the PIN works. When the PIN becomes unavailable, though, it hides the method Windows wants you to use to prove your identity.

To bring the password back:

1. Check whether another administrator account on the PC can still sign in. If so, use it for the next steps.
2. Open **Settings > Accounts > Sign-in options**.
3. Under **Additional settings**, turn **off** the switch for **For improved security, only allow Windows Hello sign-in for Microsoft accounts on this device**.
4. Sign out. On the sign-in screen, select **Sign-in options**, and the password (key) icon should appear.

Letty's laptop had no second account, so we used the reset route instead.

## Step 4: Use "I forgot my PIN"

Under the PIN box or the error message there is usually an **I forgot my PIN** link. It starts the PIN reset flow, which verifies the Microsoft account online. Microsoft documents this route in its guide to [changing or resetting your PIN in Windows](https://support.microsoft.com/en-us/windows/security/change-or-reset-your-pin-in-windows).

With the laptop online, Letty clicked **I forgot my PIN**, entered her Microsoft account email and the new password, and confirmed the security code sent to her phone. Windows then let her create a new PIN, and it worked immediately.

If the reset says the password is wrong even though you are sure it is right, reset the Microsoft account password again from another device, such as a phone, then retry a few minutes later with the laptop online.

## Step 5: If the PIN still will not stick

If a new PIN is accepted but the error returns after a restart, the local credential store may be damaged. The usual next steps are a clean boot, Safe Mode with Networking, and, for advanced users, rebuilding the NGC folder where Windows Hello keeps its data. Those steps, plus what to do when a work or school account blocks a new PIN, are laid out in order in [this Fix Tech Issues guide to PIN isn't available](https://fixtechissues.com/pin-isnt-available-windows-11/). Letty did not need them, but they are the right next stop if a reset does not hold.

Do not reset the TPM to fix this unless you understand the consequences. If BitLocker or device encryption is on, clearing the TPM can trigger a recovery key prompt at the next boot. Save that key first.

## Step 6: Decide whether to keep passwordless sign-in

Once Letty was signed in, we opened **Settings > Accounts > Sign-in options** and looked at the passwordless switch. Microsoft explains how Windows Hello and passwordless sign-in fit together in its [Configure Windows Hello](https://support.microsoft.com/en-us/windows/security/configure-windows-hello) article. We left the switch off. For a one-person shop laptop, having the password available as a fallback was worth more than hiding it. If you prefer passwordless sign-in, turn it back on only after confirming that you know your Microsoft account password and can receive security codes.

## Before you change a Microsoft account password

- Confirm you can sign in to the Microsoft account website with the new password.
- Keep the PC online the next time you sign in, so it can confirm the change.
- Know whether the passwordless switch is on, and how to turn it off.
- Keep access to the phone number or email used for Microsoft security codes.
- If BitLocker is on, keep the recovery key somewhere other than the PC.

Letty's laptop was never compromised. Changing the password was the right response to the warning email, but the laptop needed an online verification and a working reset path to catch up. Once both were in place, the PIN came back within minutes.
