const fs = require("node:fs");
const path = require("node:path");
const hre = require("hardhat");

const parse = hre.ethers.parseEther;
const INITIAL_A = parse("1000");
const INITIAL_B = parse("5000");
const FUNDING_A = parse("10000");
const FUNDING_B = parse("50000");

async function main() {
  const network = await hre.ethers.provider.getNetwork();
  if (network.chainId !== 31337n) {
    throw new Error(`Refusing deployment on chain ${network.chainId}; use a local Hardhat network (31337).`);
  }

  const [deployer] = await hre.ethers.getSigners();
  console.log(`Deploying local demo contracts with ${deployer.address}…`);

  const Factory = await hre.ethers.getContractFactory("Factory");
  const factory = await Factory.deploy();
  await factory.waitForDeployment();

  const MockToken = await hre.ethers.getContractFactory("MockToken");
  const tokenA = await MockToken.deploy("Token A", "TKNA");
  await tokenA.waitForDeployment();
  const tokenB = await MockToken.deploy("Token B", "TKNB");
  await tokenB.waitForDeployment();

  const tokenAAddress = await tokenA.getAddress();
  const tokenBAddress = await tokenB.getAddress();
  const createPairTx = await factory.createPair(tokenAAddress, tokenBAddress);
  await createPairTx.wait();

  const exchangeAddress = await factory.getPair(tokenAAddress, tokenBAddress);
  const exchange = await hre.ethers.getContractAt("Exchange", exchangeAddress);
  const token0Address = (await exchange.token0()).toLowerCase();
  const tokenAIsToken0 = token0Address === tokenAAddress.toLowerCase();

  // Seed a 1:5 TKNA/TKNB pool so swaps and liquidity views work immediately.
  await (await tokenA.mint(deployer.address, FUNDING_A)).wait();
  await (await tokenB.mint(deployer.address, FUNDING_B)).wait();
  await (await tokenA.approve(exchangeAddress, INITIAL_A)).wait();
  await (await tokenB.approve(exchangeAddress, INITIAL_B)).wait();
  const amount0 = tokenAIsToken0 ? INITIAL_A : INITIAL_B;
  const amount1 = tokenAIsToken0 ? INITIAL_B : INITIAL_A;
  await (await exchange.addLiquidity(amount0, amount1, amount0, amount1, 1n, (await hre.ethers.provider.getBlock("latest")).timestamp + 600)).wait();

  const lpTokenAddress = await exchange.lpToken();
  const deployment = {
    chainId: Number(network.chainId),
    buildHash: require("./project-state")(),
    deployedAt: new Date().toISOString(),
    blockNumber: await hre.ethers.provider.getBlockNumber(),
    deployer: deployer.address,
    addresses: {
      FACTORY: await factory.getAddress(),
      TOKEN_A: tokenAAddress,
      TOKEN_B: tokenBAddress,
      EXCHANGE: exchangeAddress,
      LP_TOKEN: lpTokenAddress,
    },
    initialLiquidity: { TKNA: "1000", TKNB: "5000" },
  };

  const manifestPath = path.resolve(__dirname, "../frontend/src/services/deployments/31337.json");
  fs.mkdirSync(path.dirname(manifestPath), { recursive: true });
  fs.writeFileSync(manifestPath, `${JSON.stringify(deployment, null, 2)}\n`, "utf8");

  console.log("Local DEX deployment complete:");
  console.log(JSON.stringify(deployment, null, 2));
  console.log(`Updated frontend deployment manifest: ${manifestPath}`);
}

main().catch((error) => {
  console.error("Local DEX deployment failed:", error);
  process.exitCode = 1;
});
