# Gravity DEX architecture

[Back to the project overview](../README.md)

Gravity DEX splits responsibilities between a browser client and Solidity contracts on a local Ethereum network. The client handles input, quotes, and wallet prompts. The contracts settle trades and track the reserves and pool shares that the client displays.

## Components

| Component | Role |
| --- | --- |
| [React interface](../frontend/src/App.jsx) | Displays balances, the swap and liquidity forms, and recent pool activity. |
| [Blockchain service](../frontend/src/services/blockchain.js) | Reads contract state through JSON-RPC, checks the network and contract addresses, verifies the active account before a write, and waits for the transaction receipt. |
| [Amount utilities](../frontend/src/services/amounts.mjs) | Convert decimal input to integer token units using `BigInt`. Calculate proportional deposits and minimum acceptable amounts without floating-point rounding. |
| [Factory](../contracts/Factory.sol) | Sorts token addresses and creates one pool per pair. Looking up A/B or B/A returns the same pool. |
| [Exchange](../contracts/Exchange.sol) | Holds reserves, quotes and executes swaps, accepts deposits, and returns both assets when liquidity is withdrawn. |
| [LPToken](../contracts/LPToken.sol) | Records each provider's share of one pool. Only that pool can mint or burn its LP tokens. |
| [MockToken](../contracts/MockToken.sol) | Supplies the two demo assets, TKNA and TKNB. The faucet uses their mint function to fund test accounts. |

## From quote to confirmation

```mermaid
sequenceDiagram
    actor Trader
    participant UI as Browser
    participant Wallet
    participant Input as Input token
    participant Pool as Exchange
    participant Output as Output token
    Trader->>UI: Enter 1 TKNA
    UI->>Pool: getAmountOut(tokenIn, amountIn)
    Pool-->>UI: Quoted output
    opt Allowance is below the requested amount
        UI->>Wallet: Request approval
        Wallet->>Input: approve(pool, amountIn)
    end
    Trader->>UI: Confirm swap
    UI->>Wallet: Request swap with minimum output and deadline
    Wallet->>Pool: swap(tokenIn, amountIn, minAmountOut, deadline)
    Pool->>Input: Transfer input from trader to pool
    Pool->>Output: Transfer output to trader
    Note over Pool: Update reserves and emit Swap and Sync
    UI->>Pool: Read updated reserves and events after receipt
```

A quote does not reserve a price. Another trade can move the reserves before the wallet transaction reaches the pool. The client therefore sets a minimum output **0.5% below the quote** and a deadline **10 minutes after the latest block timestamp**. At execution, the contract recalculates the output and reverts if the minimum is no longer met or the deadline has passed.

## Pricing and liquidity

Let `x` be the reserve of the input token, `y` the reserve of the output token, and `dx` the trader's input. With a **0.3% swap fee**, the contract calculates the output in the smallest token units and rounds down:

```text
dy = floor(y × dx × 997 / (x × 1000 + dx × 997))
```

The full input enters the pool, but only 99.7% counts toward the quoted output. The fee stays in the reserves, so the product of the reserves does not decrease after a swap. A larger trade relative to the pool moves the price further.

The first deposit sets the initial price. Total LP supply starts at the integer part of the geometric mean of the two deposited amounts; **1,000 of the smallest LP units** are permanently locked. Later deposits use the current reserve ratio and take only the amounts needed from the provider's budget. Redeeming `L` LP units returns `floor(L × reserve / totalSupply)` of each asset.

## Deployment and history

The [demo launcher](../scripts/demo.js) starts a Hardhat node on port `8545` or reuses a compatible local node. The [deployment script](../scripts/deploy.js) creates the factory and tokens, registers the pair, seeds it with 1,000 TKNA and 5,000 TKNB, and writes the addresses to the [chain 31337 manifest](../frontend/src/services/deployments/31337.json). The client validates these addresses against the deployed contracts before submitting a transaction.

The history panel reads `Swap`, `LiquidityAdded`, and `LiquidityRemoved` events from the pool. It shows up to ten recent entries from roughly the last 2,000 blocks, including trades by other accounts. Refreshing the page rebuilds that view from chain data.

The factory supports other pairs of standard ERC-20 tokens. The demo interface is configured for one pair with 18 decimals. Fee-on-transfer and rebasing tokens are outside the pool's accounting model.
