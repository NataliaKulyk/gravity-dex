# Gravity DEX frontend

React 19 single-page interface for the local Gravity DEX contracts. The app connects to MetaMask on Hardhat Localhost, reads the pair and wallet state through ethers 6, and submits swaps or liquidity changes to the `Exchange` contract.

Run `npm install` and `npm run dev` from this directory after starting and deploying the local Hardhat node. Deployment steps, contract details, and development commands are documented in [`../README.md`](../README.md).
