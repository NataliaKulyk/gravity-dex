const { expect } = require('chai');
const { ethers } = require('hardhat');
const { loadFixture } = require('@nomicfoundation/hardhat-network-helpers');
const E = ethers.parseEther;
const D = ethers.MaxUint256;
async function fixture() {
  const [owner, user, other] = await ethers.getSigners();
  const Token = await ethers.getContractFactory('MockToken');
  let a = await Token.deploy('A', 'TKNA'), b = await Token.deploy('B', 'TKNB');
  const factory = await (await ethers.getContractFactory('Factory')).deploy();
  await factory.createPair(a.target, b.target);
  const exchange = await ethers.getContractAt('Exchange', await factory.getPair(a.target, b.target));
  const token0 = await ethers.getContractAt('MockToken', await exchange.token0());
  const token1 = await ethers.getContractAt('MockToken', await exchange.token1());
  const lp = await ethers.getContractAt('LPToken', await exchange.lpToken());
  for (const person of [owner, user, other]) {
    for (const token of [token0, token1]) {
      await token.mint(person.address, E('10000'));
      await token.connect(person).approve(exchange.target, E('10000'));
    }
  }
  return { owner, user, other, factory, exchange, token0, token1, lp };
}
async function seeded() {
  const ctx = await fixture();
  await ctx.exchange.addLiquidity(E('100'), E('500'), 0, 0, 0, D);
  return ctx;
}
async function assertBacking(ctx) {
  expect(await ctx.token0.balanceOf(ctx.exchange.target)).to.equal(await ctx.exchange.reserve0());
  expect(await ctx.token1.balanceOf(ctx.exchange.target)).to.equal(await ctx.exchange.reserve1());
}
describe('Factory and LP permissions', function () {
  it('registers a unique canonical pair in both directions', async () => {
    const { factory, token0, token1, exchange } = await loadFixture(fixture);
    expect(await factory.getPair(token0.target, token1.target)).to.equal(exchange.target);
    expect(await factory.getPair(token1.target, token0.target)).to.equal(exchange.target);
    expect(await factory.allPairsLength()).to.equal(1);
    expect(BigInt(await exchange.token0())).to.be.lessThan(BigInt(await exchange.token1()));
    await expect(factory.createPair(token1.target, token0.target)).to.be.revertedWith('Pair already exists');
  });
  it('rejects zero, identical and non-contract token addresses', async () => {
    const { factory, token0, user } = await loadFixture(fixture);
    await expect(factory.createPair(token0.target, token0.target)).to.be.revertedWith('Identical addresses');
    await expect(factory.createPair(token0.target, ethers.ZeroAddress)).to.be.revertedWith('Zero address');
    await expect(factory.createPair(token0.target, user.address)).to.be.revertedWith('Token is not a contract');
  });
  it('rejects contracts without an ERC20 interface', async () => {
    const { factory, token0 } = await loadFixture(fixture);
    await expect(factory.createPair(token0.target, factory.target)).to.be.reverted;
  });
  it('only lets its own exchange mint or burn LP tokens', async () => {
    const { lp, owner } = await loadFixture(fixture);
    await expect(lp.mint(owner.address, 1)).to.be.revertedWith('Only exchange can mint/burn');
    await expect(lp.burn(owner.address, 1)).to.be.revertedWith('Only exchange can mint/burn');
  });
});
describe('Liquidity accounting and protection', function () {
  it('uses the geometric mean and permanently locks the minimum share', async () => {
    const { exchange, lp, owner } = await loadFixture(fixture);
    await expect(exchange.addLiquidity(E('100'), E('400'), E('100'), E('400'), E('200') - 1000n, D))
      .to.emit(exchange, 'LiquidityAdded').withArgs(owner.address, E('100'), E('400'), E('200') - 1000n);
    expect(await lp.balanceOf(owner.address)).to.equal(E('200') - 1000n);
    expect(await lp.balanceOf(await exchange.LOCKED_LIQUIDITY())).to.equal(1000);
  });
  it('rejects zero amounts and a deposit too small to bootstrap', async () => {
    const { exchange } = await loadFixture(fixture);
    await expect(exchange.addLiquidity(0, 10, 0, 0, 0, D)).to.be.revertedWith('Amounts must be > 0');
    await expect(exchange.addLiquidity(1, 1, 0, 0, 0, D)).to.be.revertedWith('Insufficient liquidity minted');
  });
  for (const budgets of [['10','100','10','50'], ['20','50','10','50']]) {
    it(`takes only the proportional part of budgets ${budgets[0]}/${budgets[1]}`, async () => {
      const ctx = await loadFixture(seeded), { user, exchange, token0, token1, lp } = ctx;
      const [max0,max1,used0,used1] = budgets.map(E);
      const before0 = await token0.balanceOf(user.address), before1 = await token1.balanceOf(user.address);
      const supply = await lp.totalSupply();
      await expect(exchange.connect(user).addLiquidity(max0,max1,used0,used1,0,D))
        .to.emit(exchange,'LiquidityAdded').withArgs(user.address,used0,used1,supply / 10n);
      expect(await token0.balanceOf(user.address)).to.equal(before0-used0);
      expect(await token1.balanceOf(user.address)).to.equal(before1-used1);
      await assertBacking(ctx);
    });
  }
  it('protects both token amounts and minimum LP output', async () => {
    const { exchange, user } = await loadFixture(seeded);
    const [, , minted] = await exchange.quoteAddLiquidity(E('10'),E('50'));
    for (const minima of [[E('11'),0,0], [0,E('51'),0], [0,0,minted+1n]]) {
      await expect(exchange.connect(user).addLiquidity(E('10'),E('50'),...minima,D)).to.be.revertedWith('High slippage');
    }
  });
  it('returns proportional amounts for partial removal', async () => {
    const ctx = await loadFixture(seeded), { exchange, lp, owner } = ctx;
    const amount = (await lp.balanceOf(owner.address))/2n;
    const [a,b] = await exchange.quoteRemoveLiquidity(amount);
    const before = await ctx.token0.balanceOf(owner.address);
    await expect(exchange.removeLiquidity(amount,a,b,D)).to.emit(exchange,'LiquidityRemoved').withArgs(owner.address,a,b,amount);
    expect(await ctx.token0.balanceOf(owner.address)).to.equal(before+a);
    await assertBacking(ctx);
  });
  it('withdraws all user LP while preserving the permanently locked reserves', async () => {
    const ctx = await loadFixture(seeded), { exchange, lp, owner } = ctx;
    await exchange.removeLiquidity(await lp.balanceOf(owner.address),0,0,D);
    expect(await lp.balanceOf(owner.address)).to.equal(0);
    expect(await lp.totalSupply()).to.equal(1000);
    expect(await exchange.reserve0()).to.be.gt(0);
    expect(await exchange.reserve1()).to.be.gt(0);
    await assertBacking(ctx);
  });
  it('does not let a user withdraw another provider’s LP', async () => {
    const { exchange, user } = await loadFixture(seeded);
    await expect(exchange.connect(user).removeLiquidity(E('1'),0,0,D)).to.be.reverted;
  });
  it('rejects zero, excessive and dust LP amounts', async () => {
    const { exchange, lp } = await loadFixture(seeded);
    await expect(exchange.removeLiquidity(0,0,0,D)).to.be.revertedWith('Invalid LP amount');
    await expect(exchange.removeLiquidity(await lp.totalSupply()+1n,0,0,D)).to.be.revertedWith('Invalid LP amount');
    await expect(exchange.removeLiquidity(1,0,0,D)).to.be.revertedWith('Insufficient output amount');
  });
  it('protects removal against either minimum output', async () => {
    const { exchange, lp, owner } = await loadFixture(seeded);
    const amount = (await lp.balanceOf(owner.address))/2n, [a,b] = await exchange.quoteRemoveLiquidity(amount);
    await expect(exchange.removeLiquidity(amount,a+1n,0,D)).to.be.revertedWith('High slippage');
    await expect(exchange.removeLiquidity(amount,0,b+1n,D)).to.be.revertedWith('High slippage');
  });
  it('rolls back the first transfer if the second token is not approved', async () => {
    const ctx = await loadFixture(seeded), { exchange, token0, token1, user } = ctx;
    await token1.connect(user).approve(exchange.target,0);
    const before = await token0.balanceOf(user.address);
    await expect(exchange.connect(user).addLiquidity(E('10'),E('50'),0,0,0,D)).to.be.reverted;
    expect(await token0.balanceOf(user.address)).to.equal(before);
    await assertBacking(ctx);
  });
  it('ignores unsolicited donations in tracked reserves and LP valuation', async () => {
    const { exchange, token0 } = await loadFixture(seeded);
    const quote = await exchange.quoteAddLiquidity(E('10'),E('50'));
    await token0.transfer(exchange.target,E('10'));
    expect(await exchange.reserve0()).to.equal(E('100'));
    expect(await exchange.quoteAddLiquidity(E('10'),E('50'))).to.deep.equal(quote);
  });
  it('bounds reserve arithmetic before any token transfer', async () => {
    const { exchange } = await loadFixture(fixture);
    await expect(exchange.addLiquidity(1n<<112n,1n<<112n,0,0,0,D)).to.be.revertedWith('Reserve limit');
  });
});
describe('Swap formula and invariants', function () {
  for (const reverse of [false,true]) {
    it(`quotes and executes the exact fee formula ${reverse ? '1→0' : '0→1'}`, async () => {
      const ctx = await loadFixture(seeded), { exchange, user, token0, token1 } = ctx;
      const input = reverse ? token1 : token0, output = reverse ? token0 : token1;
      const rIn = reverse ? E('500') : E('100'), rOut = reverse ? E('100') : E('500');
      const amount = E('10'), expected = rOut*amount*997n/(rIn*1000n+amount*997n);
      expect(await exchange.getAmountOut(input.target,amount)).to.equal(expected);
      const before = await output.balanceOf(user.address);
      await expect(exchange.connect(user).swap(input.target,amount,expected,D)).to.emit(exchange,'Swap').withArgs(user.address,input.target,amount,expected);
      expect(await output.balanceOf(user.address)).to.equal(before+expected);
      expect((await exchange.reserve0())*(await exchange.reserve1())).to.be.gt(E('100')*E('500'));
      await assertBacking(ctx);
    });
  }
  it('preserves precision for a one-unit input against a deep output reserve', async () => {
    const { exchange, token0 } = await loadFixture(fixture);
    await exchange.addLiquidity(10000,100000000,0,0,0,D);
    expect(await exchange.getAmountOut(token0.target,1)).to.equal(9969);
  });
  it('rejects an empty pool, invalid token and zero input', async () => {
    const { exchange, token0, user } = await loadFixture(fixture);
    await expect(exchange.getAmountOut(token0.target,1)).to.be.revertedWith('Insufficient liquidity');
    await expect(exchange.getAmountOut(user.address,1)).to.be.revertedWith('Invalid token');
    await expect(exchange.getAmountOut(token0.target,0)).to.be.revertedWith('Amount must be > 0');
  });
  it('rejects zero rounded output and excessive input', async () => {
    const { exchange, token1, token0 } = await loadFixture(seeded);
    await expect(exchange.getAmountOut(token1.target,1)).to.be.revertedWith('Insufficient output amount');
    await expect(exchange.getAmountOut(token0.target,1n<<112n)).to.be.revertedWith('Reserve limit');
  });
  it('rolls back a trade whose minimum output exceeds its quote', async () => {
    const ctx = await loadFixture(seeded), { exchange, token0, user } = ctx;
    const amount = E('10'), quote = await exchange.getAmountOut(token0.target,amount);
    await expect(exchange.connect(user).swap(token0.target,amount,quote+1n,D)).to.be.revertedWith('High slippage');
    expect(await exchange.reserve0()).to.equal(E('100')); await assertBacking(ctx);
  });
  it('rejects a stale quote after an intervening trade', async () => {
    const { exchange, token0, user } = await loadFixture(seeded);
    const old = await exchange.getAmountOut(token0.target,E('10'));
    await exchange.swap(token0.target,E('30'),0,D);
    await expect(exchange.connect(user).swap(token0.target,E('10'),old*995n/1000n,D)).to.be.revertedWith('High slippage');
  });
  it('keeps reserves backed and k nondecreasing over alternating trades', async () => {
    const ctx = await loadFixture(seeded), { exchange, token0, token1, user } = ctx;
    let k = (await exchange.reserve0())*(await exchange.reserve1());
    for (let i=1;i<=20;i++) {
      const token = i%2 ? token0 : token1;
      const quote = await exchange.getAmountOut(token.target,E(String(i)));
      await exchange.connect(user).swap(token.target,E(String(i)),quote,D);
      const next = (await exchange.reserve0())*(await exchange.reserve1());
      expect(next).to.be.gte(k); k=next; await assertBacking(ctx);
    }
  });
  it('distributes accrued fees to LP providers on withdrawal', async () => {
    const { exchange, token0, user, owner, lp } = await loadFixture(seeded);
    const supply = await lp.totalSupply();
    await exchange.connect(user).swap(token0.target,E('10'),0,D);
    const share = await lp.balanceOf(owner.address);
    const [a,b] = await exchange.quoteRemoveLiquidity(share);
    expect(a*b*supply*supply).to.be.gt(E('100')*E('500')*share*share);
  });
  it('rejects expired swaps, additions and removals', async () => {
    const { exchange, token0 } = await loadFixture(seeded);
    await expect(exchange.swap(token0.target,E('1'),0,0)).to.be.revertedWith('Transaction expired');
    await expect(exchange.addLiquidity(E('1'),E('5'),0,0,0,0)).to.be.revertedWith('Transaction expired');
    await expect(exchange.removeLiquidity(E('1'),0,0,0)).to.be.revertedWith('Transaction expired');
  });
});
describe('Adversarial ERC20 interactions', function () {
  async function custom(name) {
    const [owner] = await ethers.getSigners();
    const token = await (await ethers.getContractFactory(name)).deploy();
    const standard = await (await ethers.getContractFactory('MockToken')).deploy('Normal','NORMAL');
    const exchange = await (await ethers.getContractFactory('Exchange')).deploy(token.target,standard.target);
    for (const t of [token,standard]) { await t.mint(owner.address,E('1000')); await t.approve(exchange.target,E('1000')); }
    await exchange.addLiquidity(E('100'),E('100'),0,0,0,D);
    return { owner, token, standard, exchange };
  }
  it('rejects taxed input and rolls back reserves', async () => {
    const { token, exchange } = await custom('TaxToken'); await token.setTax(1000);
    await expect(exchange.swap(token.target,E('10'),0,D)).to.be.revertedWith('Unsupported token transfer');
    expect(await exchange.reserve0()).to.equal(E('100'));
    expect(await token.balanceOf(exchange.target)).to.equal(E('100'));
  });
  it('rejects taxed output rather than giving the user less than the minimum', async () => {
    const { token, standard, exchange } = await custom('TaxToken'); await token.setTax(1000);
    await expect(exchange.swap(standard.target,E('10'),0,D)).to.be.revertedWith('Unsupported token transfer');
    expect(await exchange.reserve1()).to.equal(E('100'));
  });
  it('rejects taxed additions and withdrawals', async () => {
    const { token, exchange } = await custom('TaxToken'); await token.setTax(1000);
    await expect(exchange.addLiquidity(E('10'),E('10'),0,0,0,D)).to.be.revertedWith('Unsupported token transfer');
    await expect(exchange.removeLiquidity(E('1'),0,0,D)).to.be.revertedWith('Unsupported token transfer');
  });
});
