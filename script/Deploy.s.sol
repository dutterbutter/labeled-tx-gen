// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import "forge-std/Script.sol";
import "forge-std/console2.sol";

import {ERC20Mock} from "../contracts/ERC20Mock.sol";
import {NFTMock} from "../contracts/NFTMock.sol";
import {SimpleAMM} from "../contracts/SimpleAMM.sol";
import {FlashLoanPool} from "../contracts/FlashLoanPool.sol";
import {HoneypotToken} from "../contracts/HoneypotToken.sol";
import {MixerMock} from "../contracts/MixerMock.sol";

contract Deploy is Script {
    function run() external {
        uint256 pk = vm.envUint("DEPLOYER_PRIVATE_KEY");
        vm.startBroadcast(pk);

        ERC20Mock A = new ERC20Mock("TokenA", "TKA", 1_000_000 ether);
        ERC20Mock B = new ERC20Mock("TokenB", "TKB", 1_000_000 ether);
        NFTMock NFT = new NFTMock();
        SimpleAMM AMM = new SimpleAMM(address(A), address(B));
        FlashLoanPool FLASH = new FlashLoanPool(address(A));
        HoneypotToken HONEY = new HoneypotToken();
        MixerMock MIX = new MixerMock();

        A.approve(address(AMM), type(uint256).max);
        B.approve(address(AMM), type(uint256).max);
        AMM.addLiquidity(50_000 ether, 50_000 ether);

        A.transfer(address(FLASH), 100_000 ether);

        vm.stopBroadcast();

        string memory json = string(
            abi.encodePacked(
                "{",
                "\"erc20A\":\"", vm.toString(address(A)), "\",",
                "\"erc20B\":\"", vm.toString(address(B)), "\",",
                "\"nft\":\"", vm.toString(address(NFT)), "\",",
                "\"amm\":\"", vm.toString(address(AMM)), "\",",
                "\"flash\":\"", vm.toString(address(FLASH)), "\",",
                "\"honeypot\":\"", vm.toString(address(HONEY)), "\",",
                "\"mixer\":\"", vm.toString(address(MIX)), "\"",
                "}"
            )
        );
        vm.createDir("data", true);
        vm.writeFile("data/addresses.json", json);
        console2.log("Deployed. Addresses written to data/addresses.json");
    }
}
