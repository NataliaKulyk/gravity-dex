# Gravity DEX

Gravity DEX is a decentralized exchange I built for my master's thesis to explore how a liquidity pool sets a price. It runs on a local Ethereum network. You can swap two test tokens, supply liquidity, and redeem your share of the pool. The Solidity contracts hold the tokens and execute each trade; the React interface lets you compare the quote with what you actually receive.

[Run the demo](#quick-start) · [Try a swap](#try-a-swap) · [Explore the architecture](docs/architecture.md)

## Quick start

Install **Node.js 22.12 or later**, then run:

```sh
git clone https://github.com/NataliaKulyk/gravity-dex.git
cd gravity-dex
npm ci
npm --prefix frontend ci
npm run demo
```

Open the URL printed in the terminal (usually [127.0.0.1:5173](http://127.0.0.1:5173)). The interface is in Ukrainian. Choose the local demo option in the top bar to use a built-in Hardhat account. It already has test ETH for gas, so you can try the full exchange without a wallet extension.

To confirm transactions in MetaMask instead, use a separate test account funded with local ETH. The RPC endpoint is `http://127.0.0.1:8545` and the chain ID is `31337`. On Windows, [Start-Demo.cmd](Start-Demo.cmd) also starts the demo after dependencies are installed. Press **Ctrl+C** to stop it. If the demo started the node, stopping it clears that session's balances and history.

## Try a swap

1. Use the faucet to claim **100 TKNA**. Open the swap form and enter **1 TKNA**.
2. A fresh pool holds **1,000 TKNA and 5,000 TKNB**. The reserve ratio suggests 5 TKNB per TKNA, but the quote is about **4.98003 TKNB**: the pool charges a 0.3% fee, and the trade itself moves the price.
3. Approve the pool to spend the input token, then confirm the swap. Compare the amount received with the quote and the entry in the pool history. Request the same quote again to see how the new reserves affect the next trade.

To try the other side of the exchange, claim TKNB as well and deposit both tokens in the liquidity tab. The pool issues **LP tokens** to represent your share. Redeem part of that share to see how much of each asset it returns at the current reserves.

## Architecture

The browser reads balances, quotes, and events from a local Hardhat node through ethers. A local account or MetaMask signs transactions. Balances and pool reserves live in the contracts, so the application needs no separate API server or database.

```mermaid
flowchart LR
    UI["React + Vite"] --> S["ethers v6"]
    S -->|reads| H["Hardhat node"]
    S -->|requests signature| W["Local account or MetaMask"]
    W -->|submits transaction| H
    subgraph Chain["Contracts on the local chain"]
        F["Factory"] -->|creates| E["Exchange pool"]
        E -->|transfers| T["TKNA and TKNB"]
        E -->|mints and burns| L["LPToken"]
    end
    H --> F
    H --> E
```

See the [architecture guide](docs/architecture.md) for the swap sequence, pricing formula, and liquidity accounting, with links to the implementation.

## Verification

Run `npm run check` to execute the [contract tests](test/dex.test.js) and [client tests](checks/), lint the frontend, and build it for production. The tests cover swap pricing, proportional withdrawals, token amounts with up to 18 decimal places, and wallet or network changes during a transaction.
