import { test, Browser, Page, APIRequest, APIResponse, expect } from '@playwright/test';
import { chromium, firefox, webkit } from 'playwright';
//---------------------get ui and api-------------------------
// test("ui testing", async ({ page, request }) => {
//     await page.goto("https://www.demoblaze.com/index.html");
//     const text = await page.locator("a[class='hrefch']").first().innerText();
//     console.log(text);
//     const response: APIResponse = await request.get("/entries");
//     const body = await response.json();
//     const req = body.Items[0].title;
//     console.log(req);
//     expect(text).toBe(req);
// })

//--------------------------post with two pdts in cart------------------------------------
// test("ui testing", async ({ page, request }) => {
//     const response: APIResponse = await request.post("/addtocart", {
//         data: [
//             {
//                 id: "6a8f1268-05b9-350d-4e28-cb121c43007c",
//                 cookie: "ZGlrc2hpdGExNzc2MzE4",
//                 flag: false,
//                 prod_id: 2
//             }, {
//                 cookie: "ZGlrc2hpdGExNzc2MzE4",
//                 flag: false,
//                 id: "548f44af-4254-a02a-d9d6-2df46e8ed736",
//                 prod_id: 1
//             }]
//     });
//     const res: APIResponse = await request.post("/viewcart", {
//         data: {
//             cookie: "ZGlrc2hpdGExNzc2MzE4", flag: true
//         }
//     });
//     const body = await res.json();
//     const total = await body.Items.length;
//     console.log(total);
//     await page.goto("https://www.demoblaze.com/cart.html#");
//     const text1 = await page.getByText("Samsung galaxy s6").first().textContent();
//     const text2 = await page.getByText("Nokia lumia 1520").first().textContent();
//     console.log(text1);
//     console.log(text2);

// })


//---------------------------loging----------------------------
// import { test, expect, APIResponse } from '@playwright/test';

test('Full E2E: Sign up, Login, Add to Cart via UI, and Validate via API', async ({ page, request }) => {
    // --- CONFIGURATION & DYNAMIC DATA ---
    const timestamp = Date.now();
    const username = `user_${timestamp}`;
    const password = 'password123';
    const apiBaseUrl = 'https://api.demoblaze.com';

    await page.goto('https://www.demoblaze.com/');

    // --- STEP 1: SIGN UP ---
    await page.locator('#signin2').click();
    await page.locator('#sign-username').fill(username);
    await page.locator('#sign-password').fill(password);

    const signUpDialogPromise = page.waitForEvent('dialog');
    await page.getByRole('button', { name: 'Sign up' }).click();
    const signUpDialog = await signUpDialogPromise;
    console.log('Sign up result:', signUpDialog.message());
    await signUpDialog.accept();

    // --- STEP 2: LOGIN ---
    await page.locator('#login2').click();
    await page.locator('#loginusername').fill(username);
    await page.locator('#loginpassword').fill(password);
    await page.getByRole('button', { name: 'Log in' }).click();

    // Wait for login to complete and capture the token
    await expect(page.locator('#nameofuser')).toBeVisible({ timeout: 10000 });
    const cookies = await page.context().cookies();
    const tokenCookie = cookies.find(c => c.name === 'tokenp_');
    const token = tokenCookie?.value;

    // Demoblaze API requires "user=" prefix for cart viewing
    const sessionCookie = `user=${token}`;
    console.log('Session Token Extracted:', token);

    // --- STEP 3: UI ACTION - ADD 2 PRODUCTS (Variable a) ---
    const products = ["Samsung galaxy s6", "Nokia lumia 1520"];

    for (const productName of products) {
        // Navigate to product
        await page.getByRole('link', { name: productName, exact: true }).click();

        // Handle the 'Product added' alert
        const addDialogPromise = page.waitForEvent('dialog');
        await page.getByText('Add to cart').click();
        const addDialog = await addDialogPromise;
        await addDialog.accept();

        // Go back to home to select next product
        await page.getByRole('link', { name: 'Home' }).click();
    }

    // Navigate to Cart UI to get "Variable a"
    await page.locator('#cartur').click();

    // 1. Define the rows locator
    const cartRows = page.locator('#tbodyid tr');

    // 2. WAIT: This will retry until the count is exactly what we expect (length of products array)
    // This prevents variableA from being calculated too early.
    await expect(cartRows).toHaveCount(products.length);

    // 3. Store the confirmed count into Variable a
    const variableA = await cartRows.count();
    console.log(`Variable a (UI Count): ${variableA}`);

    // --- STEP 4: API VALIDATION PREP ---
    // Adding a small wait here ensures the database syncs with the UI actions
    await page.waitForTimeout(1000);

    // --- STEP 4: API VALIDATION (Variable b) ---
    const cartResponse: APIResponse = await request.post(`${apiBaseUrl}/viewcart`, {
        data: {
            // Ensure the token is prefixed with "user="
            // If your token already has "user=" in it, this avoids doubling it
            cookie: token?.startsWith('user=') ? token : `user=${token}`,
            flag: true
        }
    });

    expect(cartResponse.status()).toBe(200);
    const cartBody = await cartResponse.json();

    // Log the body so you can see what the API actually sent back
    console.log('Full API Response Body:', JSON.stringify(cartBody));

    // Safety check: if Items is missing, default to an empty array so .length doesn't crash
    const items = cartBody.Items || [];
    const variableB = items.length;

    console.log(`Variable b (API Count): ${variableB}`);

    // --- STEP 5: FINAL ASSERTIONS (Assert b == a) ---
    console.log(`Asserting: API (${variableB}) equals UI (${variableA})`);
    expect(Number(variableB)).toBe(Number(variableA));

    // Deep Validation: Check if specific titles match using the /view API
    const apiTitles: string[] = [];
    for (const item of cartBody.Items) {
        const viewResponse = await request.post(`${apiBaseUrl}/view`, {
            data: { id: item.prod_id }
        });
        const viewData = await viewResponse.json();
        apiTitles.push(viewData.title.trim());
    }

    console.log('Products found in API:', apiTitles);
    for (const expectedProduct of products) {
        expect(apiTitles).toContain(expectedProduct);
    }
});